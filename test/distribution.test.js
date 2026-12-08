"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {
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

/** The class's own static methods, as a Map of name → function. */
const staticMethods = (Colour) =>
	new Map(
		Object.entries(Object.getOwnPropertyDescriptors(Colour))
			.filter(([, descriptor]) => typeof descriptor.value === "function")
			.map(([name, descriptor]) => [name, descriptor.value]),
	);

const publicStatics = (Colour) => [...staticMethods(Colour).keys()].sort();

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
			const context = vm.createContext({});
			vm.runInContext(artifact.source, context, { filename: artifact.file });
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
		const [readable, minified] = ARTIFACTS.map((a) => staticMethods(a.Colour));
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
					const a = readable.get(method)(...input);
					const b = minified.get(method)(...input);
					const same = Array.isArray(a)
						? a.length === b.length && a.every((v, j) => Object.is(v, b.at(j)))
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
		const dts = fs.readFileSync(require.resolve("../Colours.d.ts"), "utf8");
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
		const pkg = require("../package.json");
		// The entry points must be the very files this suite exercises: the
		// harness loads Colours.js and the declarations test parses Colours.d.ts,
		// so their existence is already proven; here we prove package.json
		// points consumers at them.
		assert.equal(
			pkg.main,
			"Colours.js",
			"package.json main is the tested build",
		);
		assert.equal(
			pkg.types,
			"Colours.d.ts",
			"package.json types is the tested declarations",
		);
		for (const entry of [pkg.main, pkg.types]) {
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
