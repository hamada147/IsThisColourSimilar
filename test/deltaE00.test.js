"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const {
	ARTIFACTS,
	LINKS,
	allure,
	classify,
	assertClose,
	seededRandom,
} = require("./support/harness");
const { ciede2000Reference } = require("./support/ciede2000-reference");

/**
 * Official CIEDE2000 test data from Sharma, Wu & Dalal (2005), Table 1.
 * Each row is [L1, a1, b1, L2, a2, b2, expected ΔE00]; expected values are the
 * paper's published results, rounded to 4 decimal places.
 */
const SHARMA_CASES = [
	[50.0, 2.6772, -79.7751, 50.0, 0.0, -82.7485, 2.0425],
	[50.0, 3.1571, -77.2803, 50.0, 0.0, -82.7485, 2.8615],
	[50.0, 2.8361, -74.02, 50.0, 0.0, -82.7485, 3.4412],
	[50.0, -1.3802, -84.2814, 50.0, 0.0, -82.7485, 1.0],
	[50.0, -1.1848, -84.8006, 50.0, 0.0, -82.7485, 1.0],
	[50.0, -0.9009, -85.5211, 50.0, 0.0, -82.7485, 1.0],
	[50.0, 0.0, 0.0, 50.0, -1.0, 2.0, 2.3669],
	[50.0, -1.0, 2.0, 50.0, 0.0, 0.0, 2.3669],
	[50.0, 2.49, -0.001, 50.0, -2.49, 0.0009, 7.1792],
	[50.0, 2.49, -0.001, 50.0, -2.49, 0.001, 7.1792],
	[50.0, 2.49, -0.001, 50.0, -2.49, 0.0011, 7.2195],
	[50.0, 2.49, -0.001, 50.0, -2.49, 0.0012, 7.2195],
	[50.0, -0.001, 2.49, 50.0, 0.0009, -2.49, 4.8045],
	[50.0, -0.001, 2.49, 50.0, 0.001, -2.49, 4.8045],
	[50.0, -0.001, 2.49, 50.0, 0.0011, -2.49, 4.7461],
	[50.0, 2.5, 0.0, 50.0, 0.0, -2.5, 4.3065],
	[50.0, 2.5, 0.0, 73.0, 25.0, -18.0, 27.1492],
	[50.0, 2.5, 0.0, 61.0, -5.0, 29.0, 22.8977],
	[50.0, 2.5, 0.0, 56.0, -27.0, -3.0, 31.903],
	[50.0, 2.5, 0.0, 58.0, 24.0, 15.0, 19.4535],
	[50.0, 2.5, 0.0, 50.0, 3.1736, 0.5854, 1.0],
	[50.0, 2.5, 0.0, 50.0, 3.2972, 0.0, 1.0],
	[50.0, 2.5, 0.0, 50.0, 1.8634, 0.5757, 1.0],
	[50.0, 2.5, 0.0, 50.0, 3.2592, 0.335, 1.0],
	[60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
	[63.0109, -31.0961, -5.8663, 62.8187, -29.7946, -4.0864, 1.263],
	[61.2901, 3.7196, -5.3901, 61.4292, 2.248, -4.962, 1.8731],
	[35.0831, -44.1164, 3.7933, 35.0232, -40.0716, 1.5901, 1.8645],
	[22.7233, 20.0904, -46.694, 23.0331, 14.973, -42.5619, 2.0373],
	[36.4612, 47.858, 18.3852, 36.2715, 50.5065, 21.2231, 1.4146],
	[90.8027, -2.0831, 1.441, 91.1528, -1.6435, 0.0447, 1.4441],
	[90.9257, -0.5406, -0.9208, 88.6381, -0.8985, -0.7239, 1.5381],
	[6.7747, -0.2908, -2.4247, 5.8714, -0.0985, -2.2286, 0.6377],
	[2.0776, 0.0795, -1.135, 0.9033, -0.0636, -0.5514, 0.9082],
];

/** Lab colour with the given lightness, chroma and hue angle (degrees). */
const lch = (L, C, hDeg) => [
	L,
	C * Math.cos((hDeg * Math.PI) / 180),
	C * Math.sin((hDeg * Math.PI) / 180),
];

/** A uniformly sampled Lab colour covering (and exceeding) the sRGB gamut. */
const randomLab = (rnd) => [rnd() * 100, rnd() * 256 - 128, rnd() * 256 - 128];

const RANDOM_PAIRS = 20000;

// Agreement with the independent oracle. Both evaluate the same closed-form
// expression in double precision, so any gap above rounding noise is a
// genuine formula deviation, not floating-point drift.
const ORACLE_TOLERANCE = 1e-9;

const EPIC = "Colour difference";
const FEATURE = "deltaE00 (CIEDE2000)";

for (const artifact of ARTIFACTS) {
	const Colour = artifact.Colour;

	describe(`deltaE00 [${artifact.name}]`, () => {
		describe("published reference data", () => {
			// One test per Sharma pair, so each case passes or fails on its own.
			// `n` is 1-based to match the row order in the paper's Table 1.
			SHARMA_CASES.forEach(([L1, a1, b1, L2, a2, b2, expected], i) => {
				const n = String(i + 1).padStart(2, "0");
				test(`Sharma pair #${n} gives ΔE00 = ${expected.toFixed(4)}`, async () => {
					await classify(
						{
							epic: EPIC,
							feature: FEATURE,
							story: "Matches the Sharma et al. reference table",
							severity: "blocker",
							description:
								"The 34 pairs published with the CIEDE2000 implementation notes are the " +
								"accepted conformance test for the formula. They target the a′ rescaling, " +
								"hue wrap-around, near-neutral colours and the blue-region rotation term.",
							links: [LINKS.sharma],
						},
						artifact,
					);
					await allure.parameter("pair", n);
					await allure.parameter("Lab₁", `[${L1}, ${a1}, ${b1}]`);
					await allure.parameter("Lab₂", `[${L2}, ${a2}, ${b2}]`);
					await allure.parameter("expected ΔE00", expected.toFixed(4));

					const got = Colour.deltaE00([L1, a1, b1], [L2, a2, b2]);
					// The table is rounded to 4 dp, so allow half a unit in the last place.
					assertClose(got, expected, 5e-5, `ΔE00 for pair #${n}`);
				});
			});
		});

		describe("agreement with an independent implementation", () => {
			test(`matches the reference oracle on ${RANDOM_PAIRS} random pairs`, async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Agrees with an independent transcription of the formula",
						severity: "critical",
						description:
							"Differential test: the library is compared with a separate, " +
							"case-by-case transcription of the paper (`test/support/ciede2000-reference.js`) " +
							"across the whole Lab range. This reaches branch combinations that the 34 " +
							"published pairs never exercise.",
						links: [LINKS.sharma],
					},
					artifact,
				);
				await allure.parameter("pairs", String(RANDOM_PAIRS));
				await allure.parameter("seed", "2000");
				await allure.parameter("tolerance", String(ORACLE_TOLERANCE));

				const rnd = seededRandom(2000);
				let worst = { diff: 0 };
				for (let i = 0; i < RANDOM_PAIRS; i++) {
					const p = randomLab(rnd);
					const q = randomLab(rnd);
					const diff = Math.abs(
						Colour.deltaE00(p, q) - ciede2000Reference(p, q),
					);
					if (diff > worst.diff) {
						worst = { diff, p, q };
					}
				}
				await allure.attachment(
					"worst-case pair",
					JSON.stringify(worst, null, 2),
					"application/json",
				);
				assert.ok(
					worst.diff <= ORACLE_TOLERANCE,
					`max |library − reference| = ${worst.diff} at ${JSON.stringify(worst)}`,
				);
			});

			// The mean hue h̄′ has four cases. Each test below pins one of them
			// with a hand-built pair, so a regression names the broken case.
			const MEAN_HUE_CASES = [
				{
					story: "Mean hue when the hues are within 180° (plain average)",
					pair: [lch(50, 40, 30), lch(55, 45, 80)],
				},
				{
					story: "Mean hue when the hues wrap and their sum is below 360°",
					pair: [lch(50, 40, 20), lch(55, 45, 250)],
				},
				{
					story: "Mean hue when the hues wrap and their sum is 360° or more",
					// h̄′ must come out near 0°, not near 360°: the rotation term
					// Δθ is a Gaussian centred on 275°, not a periodic function, so
					// the two are not interchangeable.
					pair: [
						[4.398930072784424, 120.33829498291016, -97.0501708984375],
						[20.203259587287903, 8.358871459960938, 7.06378173828125],
					],
				},
				{
					story: "Mean hue when one colour is achromatic",
					pair: [[50, 0, 0], lch(60, 30, 300)],
				},
			];
			for (const { story, pair } of MEAN_HUE_CASES) {
				test(story, async () => {
					await classify(
						{
							epic: EPIC,
							feature: FEATURE,
							story,
							severity: "critical",
							links: [LINKS.sharma],
						},
						artifact,
					);
					await allure.parameter("Lab₁", JSON.stringify(pair[0]));
					await allure.parameter("Lab₂", JSON.stringify(pair[1]));
					const expected = ciede2000Reference(pair[0], pair[1]);
					assertClose(
						Colour.deltaE00(pair[0], pair[1]),
						expected,
						ORACLE_TOLERANCE,
						"ΔE00",
					);
					assertClose(
						Colour.deltaE00(pair[1], pair[0]),
						expected,
						ORACLE_TOLERANCE,
						"ΔE00 (swapped)",
					);
				});
			}
		});

		describe("metric properties", () => {
			test("a colour has zero difference from itself", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Identity: ΔE00(x, x) = 0",
						severity: "critical",
					},
					artifact,
				);
				const rnd = seededRandom(1);
				for (let i = 0; i < 2000; i++) {
					const c = randomLab(rnd);
					assert.equal(
						Colour.deltaE00(c, [...c]),
						0,
						`ΔE00 of ${c} with itself`,
					);
				}
			});

			test("the difference is symmetric in its arguments", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Symmetry: ΔE00(x, y) = ΔE00(y, x)",
						severity: "critical",
						description:
							"CIEDE2000 is symmetric by construction. Asymmetry would mean the " +
							"hue-difference or mean-hue branches depend on argument order.",
						links: [LINKS.sharma],
					},
					artifact,
				);
				const pairs = SHARMA_CASES.map((r) => [r.slice(0, 3), r.slice(3, 6)]);
				const rnd = seededRandom(2);
				for (let i = 0; i < 5000; i++) {
					pairs.push([randomLab(rnd), randomLab(rnd)]);
				}
				for (const [p, q] of pairs) {
					assertClose(
						Colour.deltaE00(p, q),
						Colour.deltaE00(q, p),
						1e-10,
						`symmetry for ${p} / ${q}`,
					);
				}
			});

			test("the difference is finite and non-negative", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Range: ΔE00 is a finite, non-negative number",
						severity: "critical",
					},
					artifact,
				);
				const rnd = seededRandom(3);
				const extremes = [
					[0, 0, 0],
					[100, 0, 0],
					[100, 128, 128],
					[0, -128, -128],
				];
				const samples = [...extremes];
				for (let i = 0; i < 5000; i++) {
					samples.push(randomLab(rnd));
				}
				// Each sample is compared with the next one.
				let previous = samples.at(0);
				for (const current of samples.slice(1)) {
					const d = Colour.deltaE00(previous, current);
					assert.ok(
						Number.isFinite(d) && d >= 0,
						`ΔE00(${previous}, ${current}) = ${d}`,
					);
					previous = current;
				}
			});

			test("for neutral greys it reduces to the lightness term ΔL′ / S_L", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Neutral colours: only lightness contributes",
						severity: "normal",
						description:
							"With a* = b* = 0 the chroma and hue terms vanish, leaving the closed form " +
							"|L₂ − L₁| / S_L, with S_L = 1 + 0.015(L̄ − 50)² / √(20 + (L̄ − 50)²).",
						links: [LINKS.sharma],
					},
					artifact,
				);
				for (const [L1, L2] of [
					[0, 100],
					[20, 25],
					[50, 51],
					[90, 10],
				]) {
					const Lbar = (L1 + L2) / 2;
					const SL =
						1 + (0.015 * (Lbar - 50) ** 2) / Math.sqrt(20 + (Lbar - 50) ** 2);
					assertClose(
						Colour.deltaE00([L1, 0, 0], [L2, 0, 0]),
						Math.abs(L2 - L1) / SL,
						1e-12,
						`greys L=${L1}/${L2}`,
					);
				}
			});
		});

		test("reproduces the README example (#FF0000 vs #CC0000 ≈ 11.00)", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Documented examples stay true",
					severity: "minor",
					description:
						"Guards the number quoted in README.md's usage examples.",
				},
				artifact,
			);
			const d = Colour.deltaE00(
				Colour.hex2lab("#ff0000"),
				Colour.hex2lab("#cc0000"),
			);
			assert.equal(d.toFixed(2), "11.00");
		});
	});
}
