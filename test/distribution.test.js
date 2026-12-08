"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {
	ROOT,
	ARTIFACTS,
	allure,
	classify,
	seededRandom,
} = require("./support/harness");

const EPIC = "Distribution";

/** The public API documented in README.md and Colours.d.ts. */
const PUBLIC_API = [
	"adjustLightness",
	"deltaE00",
	"hex2lab",
	"hex2rgba",
	"lab2rgba",
	"lab2xyz",
	"rgb2xyz",
	"rgba2lab",
	"xyz2lab",
	"xyz2rgba",
];

const publicStatics = (Colour) =>
	Object.getOwnPropertyNames(Colour)
		.filter((k) => typeof Colour[k] === "function")
		.sort();

for (const artifact of ARTIFACTS) {
	describe(`loading [${artifact.name}]`, () => {
		test("require() returns the Colour class with the full public API", async () => {
			await classify(
				{
					epic: EPIC,
					feature: "CommonJS / Node.js",
					story: "require() exposes the documented API",
					severity: "blocker",
				},
				artifact,
			);
			assert.equal(typeof artifact.Colour, "function");
			assert.equal(
				artifact.Colour.name,
				"Colour",
				"class name survives minification (--keep-names)",
			);
			assert.deepEqual(publicStatics(artifact.Colour), PUBLIC_API);
		});

		test("a plain <script> (no CommonJS) defines a global Colour", async () => {
			await classify(
				{
					epic: EPIC,
					feature: "Browser <script> / jsDelivr",
					story: "Script-tag usage works without a module system",
					severity: "blocker",
					description:
						"jsDelivr users load the file with a <script> tag, where `module` does not exist. " +
						"The file is run in a fresh VM context with no `module` or `require`, the way a " +
						"browser would, and the global binding must be usable.",
				},
				artifact,
			);
			const source = fs.readFileSync(artifact.file, "utf8");
			const context = vm.createContext({});
			vm.runInContext(source, context, { filename: artifact.file });
			assert.equal(vm.runInContext("typeof module", context), "undefined");
			assert.equal(vm.runInContext("typeof Colour", context), "function");
			const d = vm.runInContext(
				"Colour.deltaE00(Colour.hex2lab('#ff0000'), Colour.hex2lab('#cc0000'))",
				context,
			);
			assert.equal(
				d,
				artifact.Colour.deltaE00(
					artifact.Colour.hex2lab("#ff0000"),
					artifact.Colour.hex2lab("#cc0000"),
				),
			);
		});
	});
}

describe("published package", () => {
	test("the minified build behaves identically to the readable build", async () => {
		await classify({
			epic: EPIC,
			feature: "Minified build",
			story: "Colours.min.js is a faithful minification",
			severity: "critical",
			description:
				"Every public method is called with the same seeded random inputs on both builds, " +
				"and the outputs must be bit-for-bit identical (Object.is), so minification cannot " +
				"silently change numerics.",
		});
		const [readable, minified] = ARTIFACTS.map((a) => a.Colour);
		const rnd = seededRandom(99);
		const byte = () => Math.floor(rnd() * 256);
		const lab = () => [rnd() * 100, rnd() * 256 - 128, rnd() * 256 - 128];
		const hex = () =>
			`#${[byte(), byte(), byte(), byte()].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
		const calls = {
			adjustLightness: () => [byte(), byte(), byte(), rnd(), rnd() * 2 - 1],
			deltaE00: () => [lab(), lab()],
			hex2lab: () => [hex()],
			hex2rgba: () => [hex()],
			lab2rgba: () => lab(),
			lab2xyz: () => lab(),
			rgb2xyz: () => [byte(), byte(), byte()],
			rgba2lab: () => [byte(), byte(), byte(), rnd()],
			xyz2lab: () => [rnd() * 100, rnd() * 100, rnd() * 110],
			xyz2rgba: () => [rnd() * 100, rnd() * 100, rnd() * 110],
		};
		assert.deepEqual(
			Object.keys(calls).sort(),
			PUBLIC_API,
			"every public method is exercised",
		);
		for (const [method, args] of Object.entries(calls)) {
			await allure.step(method, () => {
				for (let i = 0; i < 500; i++) {
					const input = args();
					const a = readable[method](...input);
					const b = minified[method](...input);
					const same = Array.isArray(a)
						? a.length === b.length && a.every((v, j) => Object.is(v, b[j]))
						: Object.is(a, b);
					assert.ok(
						same,
						`${method}(${JSON.stringify(input)}): ${JSON.stringify(a)} vs ${JSON.stringify(b)}`,
					);
				}
			});
		}
	});

	test("the type declarations cover exactly the public API", async () => {
		await classify({
			epic: EPIC,
			feature: "TypeScript declarations",
			story: "Colours.d.ts is in sync with the runtime",
			severity: "normal",
			description:
				"A stale or hand-edited Colours.d.ts would give TypeScript users methods that do " +
				"not exist, or hide ones that do. Private members must not leak into the types.",
		});
		const dts = fs.readFileSync(path.join(ROOT, "Colours.d.ts"), "utf8");
		const declared = [...dts.matchAll(/^\s*static (\w+)\(/gm)]
			.map((m) => m[1])
			.sort();
		assert.deepEqual(declared, PUBLIC_API);
	});

	test("package.json entry points exist and are listed in `files`", async () => {
		await classify({
			epic: EPIC,
			feature: "npm package",
			story: "Entry points resolve in the published tarball",
			severity: "critical",
		});
		const pkg = JSON.parse(
			fs.readFileSync(path.join(ROOT, "package.json"), "utf8"),
		);
		for (const entry of [pkg.main, pkg.types]) {
			assert.ok(fs.existsSync(path.join(ROOT, entry)), `${entry} exists`);
			assert.ok(pkg.files.includes(entry), `${entry} is in "files"`);
		}
		for (const built of [
			"Colours.min.js",
			"Colours.js.map",
			"Colours.min.js.map",
		]) {
			assert.ok(pkg.files.includes(built), `${built} is in "files"`);
		}
	});
});
