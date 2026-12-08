"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { ARTIFACTS, LINKS, allure, classify } = require("./support/harness");

const EPIC = "Input parsing";
const FEATURE = "hex2rgba";

for (const artifact of ARTIFACTS) {
	const Colour = artifact.Colour;

	describe(`hex2rgba [${artifact.name}]`, () => {
		const accepts = (story, cases, severity = "critical") =>
			test(story, async () => {
				await classify(
					{
						epic: EPIC,
						feature: FEATURE,
						story,
						severity,
						links: [LINKS.cssHex],
					},
					artifact,
				);
				for (const [input, expected] of cases) {
					await allure.step(
						`${JSON.stringify(input)} → [${expected.join(", ")}]`,
						() => {
							assert.deepEqual(
								Colour.hex2rgba(input),
								expected,
								`hex2rgba(${JSON.stringify(input)})`,
							);
						},
					);
				}
			});

		accepts("parses 6-digit #RRGGBB with full opacity", [
			["#FF8800", [255, 136, 0, 1]],
			["#000000", [0, 0, 0, 1]],
			["#FFFFFF", [255, 255, 255, 1]],
			["#3C8A21", [0x3c, 0x8a, 0x21, 1]],
		]);

		accepts("parses 8-digit #RRGGBBAA with the alpha in the last byte", [
			["#FF8800CC", [255, 136, 0, 0xcc / 255]],
			["#12345678", [0x12, 0x34, 0x56, 0x78 / 255]],
			["#00000000", [0, 0, 0, 0]],
			// Values above 0x7FFFFFFF: the red byte must survive (unsigned shift).
			["#FFFFFFFF", [255, 255, 255, 1]],
			["#80000080", [128, 0, 0, 128 / 255]],
		]);

		accepts("expands 3-digit #RGB shorthand by doubling each digit", [
			["#F80", [255, 136, 0, 1]],
			["#000", [0, 0, 0, 1]],
			["#ABC", [0xaa, 0xbb, 0xcc, 1]],
		]);

		accepts("expands 4-digit #RGBA shorthand, including its alpha", [
			["#F80F", [255, 136, 0, 1]],
			["#F808", [255, 136, 0, 0x88 / 255]],
			["#0000", [0, 0, 0, 0]],
		]);

		accepts(
			"is case-insensitive and treats the leading # as optional",
			[
				["#ff8800", [255, 136, 0, 1]],
				["#Ff8800", [255, 136, 0, 1]],
				["ff8800", [255, 136, 0, 1]],
				["f80", [255, 136, 0, 1]],
				["ff8800cc", [255, 136, 0, 0xcc / 255]],
			],
			"normal",
		);

		test("returns channels in range: RGB integers 0-255, alpha 0-1", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Output is always a valid RGBA tuple",
					severity: "critical",
				},
				artifact,
			);
			// Walk every value of a single byte through each channel position.
			for (let v = 0; v < 256; v++) {
				const h = v.toString(16).padStart(2, "0");
				const [r, g, b, a] = Colour.hex2rgba(`#${h}${h}${h}${h}`);
				for (const c of [r, g, b]) {
					assert.ok(
						Number.isInteger(c) && c === v,
						`channel ${c} for byte ${h}`,
					);
				}
				assert.equal(a, v / 255, `alpha for byte ${h}`);
				assert.ok(a >= 0 && a <= 1);
			}
		});

		test("rejects malformed input with a descriptive error", async () => {
			await classify(
				{
					epic: EPIC,
					feature: FEATURE,
					story: "Invalid input is rejected, never guessed",
					severity: "critical",
					description:
						"Only #RGB, #RGBA, #RRGGBB and #RRGGBBAA are valid. Any other length, " +
						"non-hex character or stray whitespace must throw rather than produce a colour.",
					links: [LINKS.cssHex],
				},
				artifact,
			);
			const INVALID = [
				"", // empty
				"#", // just the hash
				"#F", // 1 digit
				"#FF", // 2 digits
				"#FFFFF", // 5 digits
				"#FFFFFFF", // 7 digits
				"#FFFFFFFFF", // 9 digits
				"#GG0000", // non-hex letters
				"#12345Z",
				"##FFF", // double hash
				" #FFF", // leading whitespace
				"#FFF ", // trailing whitespace
				"#F F F",
				"0xFFF", // C-style prefix
				"#-FFFFF", // a sign parseInt would accept
				"#+FFFFF",
			];
			for (const input of INVALID) {
				await allure.step(`rejects ${JSON.stringify(input)}`, () => {
					assert.throws(
						() => Colour.hex2rgba(input),
						{ name: "Error", message: `Invalid HEX format: ${input}` },
						`expected ${JSON.stringify(input)} to be rejected`,
					);
				});
			}
		});
	});
}
