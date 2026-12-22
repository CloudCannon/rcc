import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPostbuildBlock } from "../../dist/internals.mjs";

const answers = {
	locales: ["fr", "de"],
	defaultLanguage: "en",
	useBuiltinWriteLocales: true,
	contentAtRoot: true,
	buildDir: "dist",
	roseyDir: "rosey",
	ccSource: null,
	bundledFramework: null,
};

for (const useBuiltinWriteLocales of [true, false]) {
	test(`clears _untranslated_site right before the move (built-in write-locales: ${useBuiltinWriteLocales})`, () => {
		const lines = buildPostbuildBlock({
			...answers,
			useBuiltinWriteLocales,
		}).split("\n");
		const move = lines.indexOf("mv ./dist ./_untranslated_site");
		assert.notEqual(move, -1);
		assert.equal(lines[move - 1], "rm -rf ./_untranslated_site");
	});
}
