"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const {
	ARTIFACTS,
	LINKS,
	allure,
	classify,
	assertClose,
	assertTupleClose,
	seededRandom,
} = require("./support/harness");

const EPIC = "Colour-space conversion";

/** CIE D65 reference white, 2° observer, scaled to Y = 100. */
const D65 = [95.047, 100.0, 108.883];

/** Exact CIE constants: κ = 24389/27 (the dark-segment slope of L*). */
const CIE_KAPPA = 24389 / 27;

/**
 * CIELAB (D65) reference values for sRGB colours, to 4 decimal places. They were
 * computed independently of this library with the exact CIE constants
 * (ε = 216/24389, κ = 24389/27), the IEC 61966-2-1 transfer function and
 * Lindbloom's sRGB → XYZ matrix, and match the widely quoted values
 * (e.g. red = 53.2408, 80.0925, 67.2032).
 */
const SRGB_LAB = [
	{ name: "red", rgb: [255, 0, 0], lab: [53.2408, 80.0925, 67.2032] },
	{ name: "green", rgb: [0, 255, 0], lab: [87.7347, -86.1827, 83.1793] },
	{ name: "blue", rgb: [0, 0, 255], lab: [32.297, 79.1875, -107.8602] },
	{ name: "white", rgb: [255, 255, 255], lab: [100, 0, 0] },
	{ name: "black", rgb: [0, 0, 0], lab: [0, 0, 0] },
	{ name: "mid grey", rgb: [128, 128, 128], lab: [53.585, 0, 0] },
];

/** sRGB electro-optical transfer function (IEC 61966-2-1), 0-255 → 0-1. */
const srgbToLinear = (v) => {
	const c = v / 255;
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

for (const artifact of ARTIFACTS) {
	const Colour = artifact.Colour;

	describe(`colour-space conversions [${artifact.name}]`, () => {
		describe("rgb2xyz", () => {
			const FEATURE = "rgb2xyz (sRGB → XYZ)";

			test("maps sRGB white to the D65 white point and black to the origin", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Anchors: white → D65, black → 0",
						severity: "blocker",
						links: [LINKS.lindbloom],
					},
					artifact,
				);
				assertTupleClose(Colour.rgb2xyz(255, 255, 255), D65, 1e-3, [
					"X",
					"Y",
					"Z",
				]);
				assert.deepEqual(Colour.rgb2xyz(0, 0, 0), [0, 0, 0]);
			});

			test("linearises with the sRGB transfer function on both of its segments", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Gamma decoding follows IEC 61966-2-1",
						severity: "critical",
						description:
							"For a neutral grey Y/100 equals the linearised channel value. Values at or " +
							"below 0.04045 (byte ≤ 10) use the linear segment c / 12.92, and brighter " +
							"values use ((c + 0.055) / 1.055)^2.4. Every byte value is checked, so both " +
							"segments and the breakpoint are covered.",
						links: [LINKS.srgb],
					},
					artifact,
				);
				for (let v = 0; v < 256; v++) {
					const [, Y] = Colour.rgb2xyz(v, v, v);
					assertClose(Y / 100, srgbToLinear(v), 1e-6, `Y of grey ${v}`);
				}
			});

			test("Y increases strictly with every channel", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Luminance is monotonic in R, G and B",
						severity: "normal",
					},
					artifact,
				);
				for (const channel of [0, 1, 2]) {
					let previous = -1;
					for (let v = 0; v < 256; v++) {
						const rgb = [0, 1, 2].map((c) => (c === channel ? v : 0));
						const [, Y] = Colour.rgb2xyz(...rgb);
						assert.ok(
							Y > previous,
							`Y must increase at channel ${channel} = ${v}`,
						);
						previous = Y;
					}
				}
			});
		});

		describe("xyz2lab", () => {
			const FEATURE = "xyz2lab (XYZ → CIELAB)";

			test("maps the white point to L* = 100 and the origin to L* = 0", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Anchors: white → (100, 0, 0), black → (0, 0, 0)",
						severity: "blocker",
						links: [LINKS.xyzToLab],
					},
					artifact,
				);
				assertTupleClose(Colour.xyz2lab(...D65), [100, 0, 0], 1e-9, [
					"L*",
					"a*",
					"b*",
				]);
				assertTupleClose(Colour.xyz2lab(0, 0, 0), [0, 0, 0], 1e-9, [
					"L*",
					"a*",
					"b*",
				]);
			});

			test("uses the linear segment L* = κ·Y/Yn for very dark colours", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Dark colours use the CIE linear segment",
						severity: "critical",
						description:
							"Below Y/Yn = ε ≈ 0.008856 the cube root is replaced by a straight line, " +
							"L* = κ·Y/Yn with κ = 24389/27. The library uses the classic rounded constants " +
							"(ε = 0.008856, κ/116 = 7.787); 116 × 7.787 differs from the exact κ by 5 ppm, " +
							"so agreement is checked to 1e-4 L* units.",
						links: [LINKS.xyzToLab, LINKS.cie],
					},
					artifact,
				);
				for (const Yrel of [0, 1e-4, 0.001, 0.005, 0.0088]) {
					const [L] = Colour.xyz2lab(
						D65[0] * Yrel,
						D65[1] * Yrel,
						D65[2] * Yrel,
					);
					assertClose(L, CIE_KAPPA * Yrel, 1e-4, `L* at Y/Yn = ${Yrel}`);
				}
			});

			test("gives a* = b* = 0 for every neutral (white-point-proportional) colour", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Neutral colours have no chroma",
						severity: "critical",
					},
					artifact,
				);
				for (const s of [0, 0.001, 0.0088, 0.009, 0.2, 0.5, 1]) {
					const [, a, b] = Colour.xyz2lab(D65[0] * s, D65[1] * s, D65[2] * s);
					assertClose(a, 0, 1e-9, `a* at scale ${s}`);
					assertClose(b, 0, 1e-9, `b* at scale ${s}`);
				}
			});
		});

		describe("lab2xyz", () => {
			const FEATURE = "lab2xyz (CIELAB → XYZ)";

			test("inverts xyz2lab on both segments", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Lab → XYZ → Lab round-trips",
						severity: "critical",
						description:
							"Checked on a 0.5 L* × 5 a*/b* grid that spans the dark linear segment and " +
							"the cube-root segment. The rounded CIE constants make the two segment " +
							"thresholds differ by about 1e-7, which shows up as at most ~2e-4 Lab units " +
							"near L* ≈ 8. That is far below any visible difference.",
						links: [LINKS.labToXyz],
					},
					artifact,
				);
				let worst = 0;
				for (let L = 0; L <= 100; L += 0.5) {
					for (let a = -100; a <= 100; a += 5) {
						for (let b = -100; b <= 100; b += 5) {
							const back = Colour.xyz2lab(...Colour.lab2xyz(L, a, b));
							worst = Math.max(
								worst,
								Math.abs(back[0] - L),
								Math.abs(back[1] - a),
								Math.abs(back[2] - b),
							);
						}
					}
				}
				await allure.parameter("max round-trip error", worst.toExponential(2));
				assert.ok(worst <= 2e-4, `max Lab round-trip error ${worst}`);
			});

			test("uses the inverse linear segment for very dark lightness", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Dark lightness uses the CIE inverse linear segment",
						severity: "normal",
						links: [LINKS.labToXyz, LINKS.cie],
					},
					artifact,
				);
				for (const L of [0, 1, 5, 7.9]) {
					const [, Y] = Colour.lab2xyz(L, 0, 0);
					assertClose(Y, (L / CIE_KAPPA) * 100, 1e-4, `Y at L* = ${L}`);
				}
				assertTupleClose(Colour.lab2xyz(100, 0, 0), D65, 1e-9, ["X", "Y", "Z"]);
			});
		});

		describe("xyz2rgba", () => {
			const FEATURE = "xyz2rgba (XYZ → sRGB)";

			test("produces in-gamut integer channels, clamping out-of-gamut input", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Out-of-gamut values are clamped to 0-255",
						severity: "critical",
						description:
							"XYZ values outside the sRGB gamut would map to negative or > 255 channels. " +
							"They must clamp to a displayable colour, not wrap around or produce NaN.",
					},
					artifact,
				);
				assert.deepEqual(Colour.xyz2rgba(...D65), [255, 255, 255]);
				assert.deepEqual(Colour.xyz2rgba(0, 0, 0), [0, 0, 0]);
				assert.deepEqual(
					Colour.xyz2rgba(500, 500, 500),
					[255, 255, 255],
					"far above white",
				);
				assert.deepEqual(
					Colour.xyz2rgba(-10, -10, -10),
					[0, 0, 0],
					"negative XYZ",
				);
				// Saturated XYZ outside sRGB: every channel must still be a valid byte.
				const rnd = seededRandom(7);
				for (let i = 0; i < 2000; i++) {
					const rgb = Colour.xyz2rgba(
						rnd() * 200 - 50,
						rnd() * 200 - 50,
						rnd() * 200 - 50,
					);
					for (const c of rgb) {
						assert.ok(
							Number.isInteger(c) && c >= 0 && c <= 255,
							`channel ${c}`,
						);
					}
				}
			});

			test("encodes the dark linear segment (1/255 steps survive)", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Gamma encoding follows IEC 61966-2-1",
						severity: "normal",
						links: [LINKS.srgb],
					},
					artifact,
				);
				for (let v = 0; v <= 12; v++) {
					assert.deepEqual(
						Colour.xyz2rgba(...Colour.rgb2xyz(v, v, v)),
						[v, v, v],
						`grey ${v}`,
					);
				}
			});
		});

		describe("composite conversions", () => {
			const FEATURE = "rgba2lab / hex2lab / lab2rgba";

			for (const { name, rgb, lab } of SRGB_LAB) {
				test(`sRGB ${name} converts to its published CIELAB value`, async () => {
					await classify(
						{
							epic: EPIC,
							feature: FEATURE,
							story: "sRGB reference colours match published L*a*b*",
							severity: "blocker",
							links: [LINKS.lindbloom, LINKS.xyzToLab],
						},
						artifact,
					);
					await allure.parameter("rgb", `[${rgb.join(", ")}]`);
					await allure.parameter("expected Lab", `[${lab.join(", ")}]`);
					assertTupleClose(Colour.rgba2lab(...rgb, 1), lab, 1e-4, [
						"L*",
						"a*",
						"b*",
					]);
				});
			}

			test("rgba2lab ignores alpha, and hex2lab equals hex2rgba followed by rgba2lab", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Convenience paths agree with the primitive ones",
						severity: "normal",
						description:
							"CIELAB has no alpha, so the alpha argument must not change the result, and " +
							"the HEX shortcut must give exactly what the two-step path gives.",
					},
					artifact,
				);
				for (const hex of ["#3C8A21", "#000", "#FFFFFF80", "#ABCD"]) {
					const [r, g, b] = Colour.hex2rgba(hex);
					assert.deepEqual(
						Colour.hex2lab(hex),
						Colour.rgba2lab(r, g, b, 1),
						hex,
					);
					assert.deepEqual(
						Colour.rgba2lab(r, g, b, 0),
						Colour.rgba2lab(r, g, b, 1),
						`${hex} alpha`,
					);
				}
			});

			test("lab2rgba returns an opaque, in-gamut colour even for out-of-gamut Lab", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "Lab → RGBA always yields a displayable colour",
						severity: "critical",
					},
					artifact,
				);
				assert.deepEqual(Colour.lab2rgba(100, 0, 0), [255, 255, 255, 1]);
				assert.deepEqual(Colour.lab2rgba(0, 0, 0), [0, 0, 0, 1]);
				const rnd = seededRandom(11);
				for (let i = 0; i < 2000; i++) {
					const out = Colour.lab2rgba(
						rnd() * 100,
						rnd() * 256 - 128,
						rnd() * 256 - 128,
					);
					assert.equal(out[3], 1, "alpha");
					for (const c of out.slice(0, 3)) {
						assert.ok(
							Number.isInteger(c) && c >= 0 && c <= 255,
							`channel ${c}`,
						);
					}
				}
			});

			test("RGB → Lab → RGB round-trips exactly across the sRGB cube", async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story: "In-gamut colours survive a round trip unchanged",
						severity: "blocker",
						description:
							"Every 5th value per channel, plus both ends, is converted to Lab and back. " +
							"In-gamut colours must come back byte-for-byte; any drift would mean the " +
							"forward and inverse transforms disagree.",
					},
					artifact,
				);
				const steps = [];
				for (let v = 0; v < 255; v += 5) {
					steps.push(v);
				}
				steps.push(255);
				let checked = 0;
				for (const r of steps) {
					for (const g of steps) {
						for (const b of steps) {
							const [L, A, B] = Colour.rgba2lab(r, g, b, 1);
							const back = Colour.lab2rgba(L, A, B);
							if (back[0] !== r || back[1] !== g || back[2] !== b) {
								assert.fail(
									`rgb(${r}, ${g}, ${b}) came back as rgb(${back.slice(0, 3).join(", ")})`,
								);
							}
							checked++;
						}
					}
				}
				await allure.parameter("colours checked", String(checked));
			});
		});
	});
}
