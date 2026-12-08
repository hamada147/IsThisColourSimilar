# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.2] - 2026-12-08

### Fixed

- **CIEDE2000 mean hue (`h̄'`)** was not wrapped back into `[0°, 360°)` when the two
  hues were more than 180° apart and summed to 360° or more (180° was always added
  instead of subtracted). The `ΔΘ` rotation term is not periodic, so affected pairs
  were off by up to ~2×10⁻⁴, more than the 4-decimal precision of the reference data.
  The 34 published pairs do not exercise this case; a differential test against an
  independent implementation of the paper caught it.

### Added

- Test suite rewritten by behaviour (difference, conversions, parsing, lightness,
  distribution) with independent oracles, a differential CIEDE2000 test, and 100%
  coverage enforced by `c8`.
- Allure results via `allure-node-test`, with tests classified by epic, feature,
  story and severity.
- Git hooks in `.githooks/` (Conventional Commits, DCO sign-off, signing check).
- CycloneDX SBOM generation and validation in CI, attached to releases.
- CI linting of shell scripts (ShellCheck) and workflows (actionlint), Biome lint
  over the tests, and a check that the committed build output is up to date.

### Changed

- Development moved to pnpm and Node.js 26.

## [3.0.1] - 2026-09-12

### Fixed

- **CIEDE2000 rotation term (`ΔΘ`)** was computed as `exp(+x²)` instead of
  `exp(-x²)` because the negation was applied before squaring. This threw off
  every result where the mean hue was not exactly 275°.
- **Hue-angle normalization** was missing: `atan2` returns `(-180°, 180°]` and the
  stray `% 360` was a no-op, so negative hue angles were never mapped into
  `[0°, 360°)`. This corrupted the mean-hue (`h̄'`) branch of the formula.
- **8-digit `#RRGGBBAA` hex parsing** extracted the wrong bytes (channels were
  shifted by one byte); the top byte is now read with an unsigned `>>> 24` shift.
- **`adjustLightness`** now preserves the caller's original alpha instead of
  always returning `1`, matching its documented behaviour.

Together these fixes take the implementation from **22 of 34 failing** official
Sharma, Wu & Dalal reference pairs to **all 34 passing**.

### Added

- CommonJS export so the library works with `require()` in Node.js (browser
  `<script>` global usage is unchanged).
- Test suite (`node:test`) covering all 34 CIEDE2000 reference pairs plus the
  colour-space conversions, run against both the readable and minified builds.
- Coverage reporting via `c8` and Allure report generation.
- GitHub Actions CI running the suite with coverage on every push and PR.

### Changed

- Relicensed from Apache-2.0 to **MIT** (the `package.json` `license` field
  previously and incorrectly declared `ISC`).
- Updated dev toolchain: TypeScript `^7.0.2`, esbuild `^0.28.2`.
- `package.json` metadata: correct `main`/`types`, `keywords`, `engines`,
  `files` allowlist.

<!-- markdownlint-disable-file MD043 -- no fixed heading outline applies to this document -->
<!-- Keep a Changelog repeats Added/Fixed/Changed under each version, so duplicate headings are only disallowed between siblings. -->
<!-- markdownlint-configure-file { "MD024": { "siblings_only": true } } -->
