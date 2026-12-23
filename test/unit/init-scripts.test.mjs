import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRoseyScripts } from "../../dist/internals.mjs";

const answers = {
	locales: ["fr", "de"],
	defaultLanguage: "en",
	useBuiltinWriteLocales: true,
	contentAtRoot: true,
	buildDir: "dist",
	roseyDir: "rosey",
	localesDir: "rosey/locales",
	baseFile: "rosey/base.json",
	ccSource: null,
	bundledFramework: null,
};

test("chains the steps in order", () => {
	const scripts = buildRoseyScripts(answers, "npm");
	assert.equal(
		scripts.rosey,
		"npm run rosey:generate && npm run rosey:locales && npm run rosey:client && npm run rosey:build",
	);
	assert.match(
		scripts["rosey:build"],
		/^rm -rf _untranslated_site && mv dist _untranslated_site && rosey build .* --exclusions "\\\.\(html\?\)\$"$/,
	);
});

test("leaves install-client out on a bundled framework", () => {
	const scripts = buildRoseyScripts(
		{ ...answers, bundledFramework: "astro" },
		"npm",
	);
	assert.ok(!("rosey:client" in scripts));
	assert.doesNotMatch(scripts.rosey, /rosey:client/);
});

test("passes --rosey-dir only when it matches where Rosey reads and writes", () => {
	const locales = (a) => buildRoseyScripts(a, "npm")["rosey:locales"];
	assert.match(locales(answers), /write-locales --rosey-dir rosey /);
	const custom = { ...answers, localesDir: "rosey/translations" };
	assert.match(locales(custom), /write-locales --build-dir dist /);
});
