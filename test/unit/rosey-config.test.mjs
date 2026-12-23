import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
	resolveRoseyConfig,
	resolveRoseyPaths,
} from "../../dist/internals.mjs";

// resolveRoseyConfig merges the rosey config file with ROSEY_* env vars (env
// wins). CLI flags are the top layer but are applied by the caller
// (src/cli/write-locales.ts), not here. cwd + env are injectable, so each case
// runs against a scratch dir and an explicit env object.

/** Write `files` into a fresh tmp dir and return its path. */
function scratch(files) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rcc-cfg-"));
	for (const [name, content] of Object.entries(files)) {
		fs.writeFileSync(path.join(dir, name), content);
	}
	return dir;
}

test("flow list, scalar, quoting, and line-comment stripping", () => {
	const dir = scratch({
		"rosey.yml": [
			"source: dist # build output dir",
			'tag: "data-rosey"',
			"languages: [fr, ar]",
			"default_language: en",
		].join("\n"),
	});
	const c = resolveRoseyConfig(dir, {});
	assert.deepEqual(c.languages, ["fr", "ar"]);
	assert.equal(c.source, "dist"); // trailing `# comment` stripped
	assert.equal(c.tag, "data-rosey"); // quotes removed
	assert.equal(c.defaultLanguage, "en");
});

test("block list terminates at the next top-level key", () => {
	const dir = scratch({
		"rosey.yml": ["languages:", "  - fr", "  - ar", "source: dist"].join("\n"),
	});
	const c = resolveRoseyConfig(dir, {});
	assert.deepEqual(c.languages, ["fr", "ar"]);
	assert.equal(c.source, "dist");
});

test("block list items drop comments and quotes", () => {
	const dir = scratch({
		"rosey.yml": 'languages:\n  - fr # French\n  - "de"\n',
	});
	assert.deepEqual(resolveRoseyConfig(dir, {}).languages, ["fr", "de"]);
});

test("codes YAML could read as another type stay text", () => {
	const dir = scratch({ "rosey.yml": "languages: [no, 419]\nseparator: 1" });
	const c = resolveRoseyConfig(dir, {});
	assert.deepEqual(c.languages, ["no", "419"]);
	assert.equal(c.separator, "1");
});

test("a quoted scalar keeps a literal # (not treated as a comment)", () => {
	const dir = scratch({ "rosey.yml": 'separator: "a#b"' });
	const c = resolveRoseyConfig(dir, {});
	assert.equal(c.separator, "a#b");
});

test("env overrides file (Rosey precedence)", () => {
	const dir = scratch({ "rosey.yml": "source: dist\nlanguages: [fr]" });
	const c = resolveRoseyConfig(dir, {
		ROSEY_LANGUAGES: "[de, es]",
		ROSEY_SOURCE: "_site",
	});
	assert.deepEqual(c.languages, ["de", "es"]);
	assert.equal(c.source, "_site");
});

test("env accepts a bare comma list, not just [bracketed]", () => {
	const dir = scratch({});
	const c = resolveRoseyConfig(dir, { ROSEY_LANGUAGES: "de, es" });
	assert.deepEqual(c.languages, ["de", "es"]);
});

test("rosey.json is parsed and snake_case keys are camelCased", () => {
	const dir = scratch({
		"rosey.json": JSON.stringify({
			source: "dist",
			languages: ["fr"],
			default_language: "en",
		}),
	});
	const c = resolveRoseyConfig(dir, {});
	assert.equal(c.source, "dist");
	assert.deepEqual(c.languages, ["fr"]);
	assert.equal(c.defaultLanguage, "en");
});

test("rosey.yaml wins over rosey.yml (Rosey's file search order)", () => {
	const dir = scratch({
		"rosey.yaml": "source: from_yaml",
		"rosey.yml": "source: from_yml",
	});
	assert.equal(resolveRoseyConfig(dir, {}).source, "from_yaml");
});

test("a malformed config file falls back to {} (env still applies)", () => {
	const dir = scratch({ "rosey.json": "{ not valid json" });
	const c = resolveRoseyConfig(dir, { ROSEY_SOURCE: "_site" });
	assert.equal(c.source, "_site");
});

test("no config and no env yields an empty object", () => {
	const dir = scratch({});
	assert.deepEqual(resolveRoseyConfig(dir, {}), {});
});

test("paths follow Rosey: --rosey-dir, then each config value, then the default", () => {
	const dir = scratch({ "rosey.yml": "locales: i18n/translations" });
	const config = resolveRoseyConfig(dir, {});
	assert.deepEqual(resolveRoseyPaths(undefined, config), {
		roseyDir: "i18n",
		localesDir: "i18n/translations",
		baseFile: "rosey/base.json",
	});
	const env = { ROSEY_BASE: "i18n/base.json" };
	assert.equal(
		resolveRoseyPaths(undefined, resolveRoseyConfig(dir, env)).baseFile,
		"i18n/base.json",
	);
	assert.deepEqual(resolveRoseyPaths("other", config), {
		roseyDir: "other",
		localesDir: "other/locales",
		baseFile: "other/base.json",
	});
	assert.equal(resolveRoseyPaths(undefined, {}).localesDir, "rosey/locales");
});
