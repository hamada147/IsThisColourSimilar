#!/usr/bin/env bash
#
# Generate CycloneDX SBOMs for this package (adapted from the project-baseline kit).
#
#   sbom/isthiscoloursimilar.cdx.json        RUNTIME: what the published package
#                                            ships. The library has zero runtime
#                                            dependencies, so this lists no
#                                            third-party components, by design.
#   sbom/isthiscoloursimilar-build.cdx.json  BUILD: the full toolchain (TypeScript,
#                                            esbuild, …) that produces the shipped
#                                            Colours.js / Colours.min.js.
#
# Requires pnpm 12+ (`pnpm sbom`) and an installed node_modules.
#
set -euo pipefail

OUT_DIR="${SBOM_OUT_DIR:-sbom}"
SPEC="${CYCLONEDX_SPEC:-1.6}"
NAME="isthiscoloursimilar"

grn() { printf '\033[32m%s\033[0m\n' "$*"; }
dim() { printf '\033[2m%s\033[0m\n' "$*"; }
red() { printf '\033[31m%s\033[0m\n' "$*" >&2; }

if [ ! -d node_modules ]; then
  red "✖ node_modules is missing. Run 'pnpm install --frozen-lockfile' first."
  exit 1
fi

PNPM_MAJOR="$(pnpm --version | cut -d. -f1)"
if [ "$PNPM_MAJOR" -lt 12 ]; then
  red "✖ pnpm $(pnpm --version) has no 'pnpm sbom'. Use pnpm 12+ (pinned in package.json \"packageManager\")."
  exit 1
fi

mkdir -p "$OUT_DIR"

dim "→ Runtime SBOM (CycloneDX ${SPEC}, production dependencies only)…"
pnpm sbom \
  --sbom-format cyclonedx \
  --sbom-type library \
  --sbom-spec-version "$SPEC" \
  --prod \
  --out "${OUT_DIR}/${NAME}.cdx.json" >/dev/null
grn "✔ ${OUT_DIR}/${NAME}.cdx.json"

dim "→ Build SBOM (CycloneDX ${SPEC}, including development dependencies)…"
pnpm sbom \
  --sbom-format cyclonedx \
  --sbom-type library \
  --sbom-spec-version "$SPEC" \
  --out "${OUT_DIR}/${NAME}-build.cdx.json" >/dev/null
grn "✔ ${OUT_DIR}/${NAME}-build.cdx.json"
