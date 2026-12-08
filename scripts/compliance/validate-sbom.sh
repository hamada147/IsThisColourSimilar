#!/usr/bin/env bash
#
# Validate the CycloneDX SBOMs in sbom/ (adapted from the project-baseline kit).
#
# 1. Schema validation with cyclonedx-cli, when it is installed (always in CI).
# 2. Content checks that a schema cannot express:
#      - the runtime SBOM lists exactly the package's production dependencies
#        (zero today), so a new runtime dependency cannot slip in unnoticed;
#      - the build SBOM is non-empty, i.e. the generator really read the lockfile.
#
#   Install the CLI:  https://github.com/CycloneDX/cyclonedx-cli/releases
#   macOS:            brew install cyclonedx/cyclonedx/cyclonedx-cli
#
set -euo pipefail

OUT_DIR="${SBOM_OUT_DIR:-sbom}"
STRICT="${SBOM_VALIDATE_STRICT:-1}" # 1 = require cyclonedx-cli (CI default)
NAME="isthiscoloursimilar"
RUNTIME="${OUT_DIR}/${NAME}.cdx.json"
BUILD="${OUT_DIR}/${NAME}-build.cdx.json"

grn() { printf '\033[32m%s\033[0m\n' "$*"; }
dim() { printf '\033[2m%s\033[0m\n' "$*"; }
red() { printf '\033[31m%s\033[0m\n' "$*" >&2; }
ylw() { printf '\033[33m%s\033[0m\n' "$*" >&2; }

for f in "$RUNTIME" "$BUILD"; do
  if [ ! -f "$f" ]; then
    red "✖ $f not found. Run scripts/compliance/generate-sbom.sh first."
    exit 1
  fi
done

FAILED=0

# -- 1. Schema validation ------------------------------------------------------
if command -v cyclonedx-cli >/dev/null 2>&1; then
  CDX=cyclonedx-cli
elif command -v cyclonedx >/dev/null 2>&1; then
  CDX=cyclonedx
else
  CDX=""
fi

if [ -n "$CDX" ]; then
  for f in "$RUNTIME" "$BUILD"; do
    dim "→ Validating $f against the CycloneDX schema…"
    if "$CDX" validate --input-file "$f" --input-format json --fail-on-errors; then
      grn "✔ $f (schema)"
    else
      red "✖ $f failed schema validation"
      FAILED=1
    fi
  done
elif [ "$STRICT" = "1" ]; then
  red "✖ cyclonedx-cli not found and SBOM_VALIDATE_STRICT=1."
  dim "  Install it, or re-run with SBOM_VALIDATE_STRICT=0 to run the content checks only."
  exit 1
else
  ylw "⚠ cyclonedx-cli not found. Skipping schema validation (content checks only)."
fi

# -- 2. Content checks -----------------------------------------------------------
node - "$RUNTIME" "$BUILD" <<'EOF' || FAILED=1
const fs = require("node:fs");
const [runtimePath, buildPath] = process.argv.slice(2);
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
let failed = false;
const fail = (msg) => { console.error(`\x1b[31m✖ ${msg}\x1b[0m`); failed = true; };
const ok = (msg) => console.log(`\x1b[32m✔ ${msg}\x1b[0m`);

const load = (p) => {
  const bom = JSON.parse(fs.readFileSync(p, "utf8"));
  if (bom.bomFormat !== "CycloneDX" || typeof bom.specVersion !== "string") {
    fail(`${p} is not a CycloneDX document`);
  }
  const root = bom.metadata?.component;
  if (root?.name !== pkg.name || root?.version !== pkg.version) {
    fail(`${p} describes ${root?.name}@${root?.version}, expected ${pkg.name}@${pkg.version}`);
  }
  return bom.components ?? [];
};

const runtime = load(runtimePath);
const prodDeps = Object.keys(pkg.dependencies ?? {}).sort();
const listed = [...new Set(runtime.map((c) => (c.group ? `${c.group}/${c.name}` : c.name)))].sort();
if (prodDeps.length === 0 && runtime.length !== 0) {
  fail(`${runtimePath} lists ${runtime.length} components, but package.json has no runtime dependencies`);
} else if (!prodDeps.every((d) => listed.includes(d))) {
  fail(`${runtimePath} is missing runtime dependencies: ${prodDeps.filter((d) => !listed.includes(d)).join(", ")}`);
} else {
  ok(`${runtimePath} (${runtime.length} third-party components; package has ${prodDeps.length} runtime dependencies)`);
}

const build = load(buildPath);
const devDeps = Object.keys(pkg.devDependencies ?? {});
const missingDev = devDeps.filter((d) => !build.some((c) => (c.group ? `${c.group}/${c.name}` : c.name) === d));
if (build.length === 0) {
  fail(`${buildPath} lists zero components. The generator almost certainly failed.`);
} else if (missingDev.length) {
  fail(`${buildPath} is missing direct dev dependencies: ${missingDev.join(", ")}`);
} else {
  ok(`${buildPath} (${build.length} components)`);
}
process.exit(failed ? 1 : 0);
EOF

exit "$FAILED"
