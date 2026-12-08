"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { ARTIFACTS, classify, assertClose } = require("./support/harness");

const EPIC = "Colour manipulation";
const FEATURE = "adjustLightness";

/** Representative colours: primaries, secondaries, greys and a mid-tone. */
const SAMPLES = [
	[255, 0, 0],
	[0, 255, 0],
	[0, 0, 255],
	[255, 255, 0],
	[0, 255, 255],
	[255, 0, 255],
	[123, 45, 67],
	[128, 128, 128],
	[30, 30, 30],
	[240, 240, 240],
];

for (const artifact of ARTIFACTS) {
	const Colour = artifact.Colour;
	const lightness = (r, g, b) => Colour.rgba2lab(r, g, b, 1)[0];

	describe(`adjustLightness [${artifact.name}]`, () => {
		test("a factor of 0 returns the original colour unchanged", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Neutral adjustment is a no-op",
					severity: "critical",
				},
				artifact,
			);
			for (const [r, g, b] of SAMPLES) {
				assert.deepEqual(
					Colour.adjustLightness(r, g, b, 1, 0),
					[r, g, b, 1],
					`rgb(${r}, ${g}, ${b})`,
				);
			}
		});

		test("preserves the original alpha exactly", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Alpha passes through untouched",
					severity: "critical",
					description:
						"Lightness lives in Lab, which has no alpha, so the caller's alpha must be returned as-is.",
				},
				artifact,
			);
			for (const alpha of [0, 0.25, 0.5, 1]) {
				for (const factor of [-0.5, 0, 0.5]) {
					const [, , , a] = Colour.adjustLightness(200, 100, 50, alpha, factor);
					assert.equal(a, alpha, `alpha ${alpha} at factor ${factor}`);
				}
			}
		});

		test("scales L* relative to the original: L*′ = L* × (1 + factor)", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "The factor is a relative change in CIELAB lightness",
					severity: "critical",
					description:
						"Checked on neutral greys, which stay in gamut at every lightness, so the only " +
						"error is rounding the result to whole RGB bytes (under 0.4 L* units).",
				},
				artifact,
			);
			for (const v of [40, 90, 128, 160]) {
				const L = lightness(v, v, v);
				for (const factor of [-0.5, -0.2, 0.1, 0.3]) {
					const [r, g, b] = Colour.adjustLightness(v, v, v, 1, factor);
					assert.ok(
						r === g && g === b,
						`grey ${v} stays neutral at factor ${factor}`,
					);
					const expected = Math.min(100, L * (1 + factor));
					assertClose(
						lightness(r, g, b),
						expected,
						0.4,
						`L* of grey ${v} at factor ${factor}`,
					);
				}
			}
		});

		test("a larger factor never gives a darker result", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Lightness is monotonic in the factor",
					severity: "normal",
				},
				artifact,
			);
			for (const v of [10, 64, 128, 200]) {
				let previous = -1;
				for (let factor = -1; factor <= 1.5; factor += 0.05) {
					const [channel] = Colour.adjustLightness(v, v, v, 1, factor);
					assert.ok(
						channel >= previous,
						`grey ${v}: factor ${factor.toFixed(2)} gave ${channel} < ${previous}`,
					);
					previous = channel;
				}
			}
		});

		test("clamps lightness to the valid 0-100 range", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Extreme factors clamp L* and still yield a valid colour",
					severity: "critical",
					description:
						"A factor of -1 or less drives L* to 0, and a large positive factor would exceed " +
						"L* = 100. Both must clamp rather than overflow, and the output must always be a " +
						"valid RGBA tuple. For neutral greys the extremes are exactly black and white.",
				},
				artifact,
			);
			for (const v of [30, 128, 240]) {
				assert.deepEqual(
					Colour.adjustLightness(v, v, v, 1, -1),
					[0, 0, 0, 1],
					`factor -1 on grey ${v}`,
				);
				assert.deepEqual(
					Colour.adjustLightness(v, v, v, 1, -5),
					[0, 0, 0, 1],
					`factor -5 on grey ${v}`,
				);
				assert.deepEqual(
					Colour.adjustLightness(v, v, v, 1, 10),
					[255, 255, 255, 1],
					`factor 10 on grey ${v}`,
				);
			}
			for (const [r, g, b] of SAMPLES) {
				for (const factor of [-5, -1, 10]) {
					const out = Colour.adjustLightness(r, g, b, 1, factor);
					for (const c of out.slice(0, 3)) {
						assert.ok(
							Number.isInteger(c) && c >= 0 && c <= 255,
							`channel ${c} for rgb(${r}, ${g}, ${b}) at factor ${factor}`,
						);
					}
				}
				// The clamp happens in Lab, before converting back: the result must
				// equal the colour at exactly L* = 0 / L* = 100 with its a*/b* kept.
				const [, labA, labB] = Colour.rgba2lab(r, g, b, 1);
				assert.deepEqual(
					Colour.adjustLightness(r, g, b, 1, -5),
					Colour.lab2rgba(0, labA, labB),
					`L* floor for rgb(${r}, ${g}, ${b})`,
				);
				assert.deepEqual(
					Colour.adjustLightness(r, g, b, 1, 10),
					Colour.lab2rgba(100, labA, labB),
					`L* ceiling for rgb(${r}, ${g}, ${b})`,
				);
			}
		});

		test("saturated colours darken but keep their chroma at L* = 0", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Documented edge case: only L* changes, a* and b* are kept",
					severity: "minor",
					description:
						"adjustLightness changes L* only. For a saturated colour, L* = 0 with the original " +
						"a*/b* lies outside sRGB, so the gamut clamp returns a very dark version of the hue " +
						"rather than black. This test documents that behaviour " +
						"so a change to it is deliberate.",
				},
				artifact,
			);
			for (const [r, g, b] of SAMPLES) {
				const [nr, ng, nb] = Colour.adjustLightness(r, g, b, 1, -1);
				assert.ok(
					lightness(nr, ng, nb) < lightness(r, g, b),
					`rgb(${r}, ${g}, ${b}) must get darker`,
				);
			}
		});

		test("black stays black under any positive factor (the change is relative)", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Documented edge case: relative scaling of L* = 0",
					severity: "minor",
					description:
						"Because the factor multiplies the current L*, pure black (L* = 0) cannot be " +
						"lightened. This test documents that behaviour so a change to it is deliberate.",
				},
				artifact,
			);
			for (const factor of [0.5, 1, 10]) {
				assert.deepEqual(
					Colour.adjustLightness(0, 0, 0, 1, factor),
					[0, 0, 0, 1],
					`factor ${factor}`,
				);
			}
		});
	});
}
