"use strict";

/**
 * Shared test harness.
 *
 * - Loads BOTH shipped builds, so every behaviour is checked against the
 *   readable build and the minified build that jsDelivr also serves.
 * - Wraps the Allure runtime API so each test declares where it sits in the
 *   report (epic → feature → story), how much a failure matters (severity),
 *   and which build it ran against (parameter).
 *
 * The Allure calls only record metadata when the suite runs with
 * `--import allure-node-test/setup` (see `pnpm run test:ci`). Under a plain
 * `node --test` they are no-ops, so `pnpm test` works without Allure.
 */

const fs = require("node:fs");
const assert = require("node:assert/strict");
const allure = require("allure-js-commons");

// Each build is named with literal paths: the modules and their sources are
// fixed files in this repository, never computed from input.
const ARTIFACTS = [
	{
		name: "Colours.js",
		file: require.resolve("../../Colours.js"),
		source: fs.readFileSync(require.resolve("../../Colours.js"), "utf8"),
		Colour: require("../../Colours.js"),
	},
	{
		name: "Colours.min.js",
		file: require.resolve("../../Colours.min.js"),
		source: fs.readFileSync(require.resolve("../../Colours.min.js"), "utf8"),
		Colour: require("../../Colours.min.js"),
	},
];

const LINKS = {
	sharma: {
		url: "https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/",
		name: "Sharma, Wu & Dalal (2005), CIEDE2000 implementation notes",
	},
	lindbloom: {
		url: "http://www.brucelindbloom.com/index.html?Eqn_RGB_XYZ_Matrix.html",
		name: "Bruce Lindbloom, RGB/XYZ matrices (sRGB, D65)",
	},
	xyzToLab: {
		url: "http://www.brucelindbloom.com/index.html?Eqn_XYZ_to_Lab.html",
		name: "Bruce Lindbloom, XYZ to L*a*b*",
	},
	labToXyz: {
		url: "http://www.brucelindbloom.com/index.html?Eqn_Lab_to_XYZ.html",
		name: "Bruce Lindbloom, L*a*b* to XYZ",
	},
	cie: {
		url: "https://cie.co.at/publications/colorimetry-part-4-cie-1976-lab-colour-space-0",
		name: "CIE 015 / ISO 11664-4, CIE 1976 L*a*b* colour space",
	},
	srgb: {
		url: "https://www.w3.org/Graphics/Color/srgb",
		name: "IEC 61966-2-1 (sRGB), transfer function",
	},
	cssHex: {
		url: "https://www.w3.org/TR/css-color-4/#hex-notation",
		name: "CSS Color 4, hex notation",
	},
};

/**
 * Record the Allure classification of the running test.
 *
 * @param {object} m
 * @param {string} m.epic       Top-level capability (e.g. "Colour difference").
 * @param {string} m.feature    Public method or area under test.
 * @param {string} m.story      The behaviour this test pins down.
 * @param {"blocker"|"critical"|"normal"|"minor"|"trivial"} [m.severity]
 * @param {string} [m.description] Why the behaviour matters (Markdown).
 * @param {Array<{url: string, name: string}>} [m.links] Reference documents
 *   (entries of LINKS).
 * @param {{name: string}} [artifact] The build under test.
 */
async function classify(m, artifact) {
	await allure.epic(m.epic);
	await allure.feature(m.feature);
	await allure.story(m.story);
	await allure.severity(m.severity ?? "normal");
	if (m.description) {
		await allure.description(m.description);
	}
	for (const { url, name } of m.links ?? []) {
		await allure.link(url, name);
	}
	if (artifact) {
		await allure.parameter("build", artifact.name);
	}
}

/** Assert |actual - expected| <= tolerance with a readable failure message. */
function assertClose(actual, expected, tolerance, what = "value") {
	assert.ok(
		Math.abs(actual - expected) <= tolerance,
		`${what}: got ${actual}, expected ${expected} ± ${tolerance} (off by ${Math.abs(actual - expected)})`,
	);
}

/** Assert two numeric tuples agree element-wise within a tolerance. */
function assertTupleClose(actual, expected, tolerance, labels) {
	assert.equal(actual.length, expected.length, "tuple length");
	actual.forEach((v, i) => {
		assertClose(v, expected.at(i), tolerance, labels?.at(i) ?? `[${i}]`);
	});
}

/**
 * Deterministic pseudo-random generator (mulberry32), so sampled property
 * tests are reproducible: a failure always reports the same inputs.
 */
function seededRandom(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

module.exports = {
	ARTIFACTS,
	LINKS,
	allure,
	classify,
	assertClose,
	assertTupleClose,
	seededRandom,
};
