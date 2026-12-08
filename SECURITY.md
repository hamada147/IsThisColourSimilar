# Security Policy

## Supported versions

Security fixes are released for the current major version only. Older majors are
end-of-life and will not be patched; upgrade to the latest release.

| Version | Supported |
| ------- | --------- |
| 3.x (latest release, `master`) | ✅ |
| < 3.0 | ❌ |

## Reporting a vulnerability

**Do not open a public issue for security problems.**

Report privately to **<moussa.ahmed95@gmail.com>**, with a subject line starting with
`[SECURITY] IsThisColourSimilar`.

Please include:

* A description of the issue and its impact.
* The affected version or commit SHA, and how the library is loaded (jsDelivr,
  `require()`, bundled, etc.).
* Reproduction steps or a proof of concept.
* Any suggested remediation.

### What to expect

| Stage | Target |
| ----- | ------ |
| Acknowledgement of your report | within 3 business days |
| Initial assessment and severity rating | within 10 business days |
| Fix or documented mitigation for high/critical issues | within 30 days of confirmation |

You will be kept updated as the investigation progresses and credited in the release
notes unless you ask not to be.

## Disclosure policy

This project follows coordinated disclosure. Please allow a reasonable window for a fix
to ship before disclosing publicly. A disclosure date will be agreed with you, and a
GitHub Security Advisory will be published once a patched release is available.

## Scope

In scope:

* The library source (`Colours.ts`) and the compiled artifacts committed to this
  repository and served over jsDelivr (`Colours.js`, `Colours.min.js`, `Colours.d.ts`
  and their source maps).
* The build and CI pipeline and the dependency manifests (`package.json`,
  `pnpm-lock.yaml`, `pnpm-workspace.yaml`).
* The browser demo (`index.html`).

Out of scope:

* Findings in development-only dependencies (Biome, c8, esbuild, TypeScript, Allure)
  that cannot affect the published library, which has **zero runtime dependencies**.
  These are still welcome as regular issues or pull requests.
* Automated scanner output with no demonstrated impact.
* Imprecise colour-difference results. Those are correctness bugs; please open a
  regular issue.
* Denial of service through sheer volume, social engineering and physical attacks.

## Security practices in this repository

* The published library has no runtime dependencies, so it pulls no third-party code
  into your application.
* The development toolchain is pinned by `pnpm-lock.yaml` and installed in CI with
  `--frozen-lockfile`.
* Dependency advisories are monitored with Dependabot and `pnpm audit`.
* CycloneDX SBOMs (runtime and build toolchain) are generated and schema-validated on
  every push and pull request, and attached to every GitHub release.
* Commits are cryptographically signed and carry a DCO sign-off (see [DCO.md](DCO.md)).

<!-- markdownlint-disable-file MD043 -- no fixed heading outline applies to this document -->
