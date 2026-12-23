import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
	mergeTranslations,
	normalizeSourceNode,
	prepareTranslations,
	validateHtml,
} from "../../dist/internals.mjs";
import { writeLocales } from "../../dist/write-locales.mjs";
import { looseListCases } from "./loose-list-cases.mjs";

const CLI = fileURLToPath(new URL("../../dist/cli/index.js", import.meta.url));

const entry = (original, value = original, extra = {}) => ({
	original,
	value,
	_base_original: original,
	...extra,
});

function seed(entries, { file = "fr.json", base = {} } = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "rcc-tr-"));
	const roseyDir = path.join(root, "rosey");
	const localeFile = path.join(roseyDir, "locales", file);
	const taskFile = path.join(roseyDir, ".rcc", "translation-task-fr.json");
	fs.mkdirSync(path.dirname(localeFile), { recursive: true });
	fs.writeFileSync(localeFile, JSON.stringify(entries));
	fs.writeFileSync(
		path.join(roseyDir, "base.json"),
		JSON.stringify({ version: 2, keys: base }),
	);
	const read = (p) => JSON.parse(fs.readFileSync(p, "utf-8"));
	return {
		root,
		roseyDir,
		localeFile,
		taskFile,
		entries: () => read(localeFile),
		prepare: (options) =>
			prepareTranslations({ roseyDir, locale: "fr", ...options }),
		merge: (options) =>
			mergeTranslations({ roseyDir, locale: "fr", ...options }),
		/** Fill in task values: { section: { key: value } }. */
		fill(values) {
			const task = read(taskFile);
			for (const [section, byKey] of Object.entries(values)) {
				for (const [key, value] of Object.entries(byKey)) {
					task[section][key].value = value;
				}
			}
			fs.writeFileSync(taskFile, JSON.stringify(task));
		},
	};
}

for (const [name, a, b, equal] of looseListCases) {
	test(`list compare: ${name}`, () => {
		assert.equal(normalizeSourceNode(a) === normalizeSourceNode(b), equal);
	});
}

test("prepare sorts entries into sections and never writes the locale file", async () => {
	const site = seed({
		"home:new": entry("New text"),
		"home:again": entry("Read more"),
		"blog:more": entry("Read more", "Lire la suite"),
		"home:stale": entry("Old", "Ancien", { _base_original: "Changed" }),
		"home:list": entry("<ul><li>x</li></ul>", "<ul><li>y</li></ul>", {
			_base_original: "<ul><li><p>x</p></li></ul>",
		}),
		"home:brand": entry("Rosey", "Rosey", { _kept_original: true }),
		"home:brand_changed": entry("Rosey", "Rosey", {
			_kept_original: true,
			_base_original: "Rosey 2",
		}),
		"home:no_base": { original: "Kept", value: "Gardé" },
	});
	const before = fs.readFileSync(site.localeFile, "utf-8");
	const result = await site.prepare();
	const task = JSON.parse(fs.readFileSync(site.taskFile, "utf-8"));

	assert.deepEqual(task.untranslated, { "home:new": { original: "New text" } });
	assert.deepEqual(task.reused, {
		"home:again": { original: "Read more", value: "Lire la suite" },
	});
	assert.deepEqual(task.stale, {
		"home:stale": {
			old_original: "Old",
			new_original: "Changed",
			old_value: "Ancien",
		},
		"home:brand_changed": {
			old_original: "Rosey",
			new_original: "Rosey 2",
			old_value: "Rosey",
		},
	});
	assert.equal(result.kept, 1);
	assert.equal(result.current, 3);
	assert.equal(fs.readFileSync(site.localeFile, "utf-8"), before);
});

test("prepare lists untranslated field entries instead of including them", async () => {
	const site = seed(
		{
			title: entry("About", "About", { _from_field: true }),
			alt: entry("A cat", "Un chat", { _from_field: true }),
		},
		{ base: { title: { original: "About", pages: { "about.html": 1 } } } },
	);
	const result = await site.prepare();
	assert.deepEqual(result.untranslatedFields, [
		{ key: "title", original: "About", pages: ["about.html"] },
	]);
	assert.equal(result.taskFile, null);
	assert.ok(!fs.existsSync(path.dirname(site.taskFile)));
});

test("prepare takes tone examples from different key prefixes", async () => {
	const site = seed({
		"a|one": entry("Some text one", "Un"),
		"a|two": entry("Some text two", "Deux"),
		"b|one": entry("Some text three", "Trois"),
		"c|new": entry("New"),
	});
	const { task } = await site.prepare({ examples: 2, separator: "|" });
	assert.deepEqual(
		task._meta.tone_examples.map(({ key }) => key),
		["a|one", "b|one"],
	);
});

test("merge writes values, marks kept entries and leaves blanks for next time", async () => {
	const site = seed({
		b_text: entry("Hello"),
		a_brand: entry("Rosey"),
		c_blank: entry("Later"),
		d_unkept: entry("Old", "Old", {
			_kept_original: true,
			_base_original: "New",
			note: "mine",
		}),
	});
	await site.prepare();
	site.fill({
		untranslated: { b_text: "Bonjour", a_brand: "Rosey", c_blank: " " },
		stale: { d_unkept: "Nouveau" },
	});
	const result = await site.merge();

	assert.deepEqual(result.kept, ["a_brand"]);
	assert.deepEqual(result.blank, ["c_blank"]);
	assert.deepEqual(site.entries(), {
		a_brand: entry("Rosey", "Rosey", { _kept_original: true }),
		b_text: entry("Hello", "Bonjour"),
		c_blank: entry("Later"),
		d_unkept: entry("New", "Nouveau", { note: "mine" }),
	});
	assert.ok(!fs.existsSync(path.dirname(site.taskFile)));

	const again = await site.prepare();
	assert.deepEqual(Object.keys(again.task.untranslated), ["c_blank"]);
});

test("a source that changes after prepare stays stale after merge", async () => {
	const site = seed({
		stale: entry("One", "Un", { _base_original: "Two" }),
		fresh: entry("Hello"),
	});
	await site.prepare();
	const moved = site.entries();
	moved.stale._base_original = "Three";
	moved.fresh._base_original = "Hello there";
	fs.writeFileSync(site.localeFile, JSON.stringify(moved));
	site.fill({ stale: { stale: "Deux" }, untranslated: { fresh: "Bonjour" } });
	await site.merge();

	assert.equal(site.entries().stale.original, "Two");
	const { task } = await site.prepare();
	assert.deepEqual(Object.keys(task.stale).sort(), ["fresh", "stale"]);
});

test("a build between prepare and merge keeps the task file and locale list", async () => {
	const base = {
		title: { original: "Hello", value: null, pages: {}, total: 1 },
	};
	const site = seed({ title: entry("Hello") }, { base });
	await site.prepare();
	const task = fs.readFileSync(site.taskFile, "utf-8");
	const dest = path.join(site.root, "dist");
	fs.mkdirSync(dest);
	await writeLocales({ roseyDir: site.roseyDir, dest });

	assert.equal(fs.readFileSync(site.taskFile, "utf-8"), task);
	assert.deepEqual(
		JSON.parse(fs.readFileSync(path.join(dest, "_rcc/locales.json"), "utf-8")),
		{ locales: ["fr"] },
	);

	site.fill({ untranslated: { title: "Bonjour" } });
	await site.merge();
	const merged = fs.readFileSync(site.localeFile, "utf-8");
	await writeLocales({ roseyDir: site.roseyDir, dest });
	assert.equal(fs.readFileSync(site.localeFile, "utf-8"), merged);
});

test("merge skips missing keys and keys that moved to a field", async () => {
	const site = seed({ gone: entry("A"), moved: entry("B"), stays: entry("C") });
	await site.prepare();
	site.fill({ untranslated: { gone: "a", moved: "b", stays: "c" } });
	const { gone: _, ...rest } = site.entries();
	rest.moved._from_field = true;
	fs.writeFileSync(site.localeFile, JSON.stringify(rest));
	const result = await site.merge();

	assert.deepEqual(
		result.skipped.map(({ key }) => key),
		["gone", "moved"],
	);
	assert.equal(site.entries().moved.value, "B");
	assert.equal(site.entries().stays.value, "c");
});

test("a dry run or an unfilled task file changes nothing", async () => {
	const site = seed({ title: entry("Hello") });
	await site.prepare();
	const before = fs.readFileSync(site.localeFile, "utf-8");
	await site.merge();
	assert.ok(fs.existsSync(site.taskFile), "unfilled task file kept");
	site.fill({ untranslated: { title: "Bonjour" } });
	const result = await site.merge({ dryRun: true });

	assert.equal(result.merged.length, 1);
	assert.equal(fs.readFileSync(site.localeFile, "utf-8"), before);
	assert.ok(fs.existsSync(site.taskFile));
});

test("HTML differences are reported and still merged", async () => {
	const site = seed({ text: entry("<p>Hi <b>you</b></p>") });
	await site.prepare();
	site.fill({ untranslated: { text: "<p>Salut <b>toi</p>" } });
	const { htmlWarnings } = await site.merge();
	assert.deepEqual(htmlWarnings[0].issues, [
		"</b>: 1 in the original, 0 in the translation",
	]);
	assert.equal(site.entries().text.value, "<p>Salut <b>toi</p>");
	assert.ok(!fs.existsSync(site.taskFile));
});

test("validateHtml compares tags, links and sources", () => {
	const same = [
		[
			'<a href="/a">a</a> <a href="/b">b</a>',
			"<a href='/b'>b</a> <a href=/a>a</a>",
		],
		["a<br/>b", "a<br>b"],
		['<img src="/x.png" alt="cat">', '<img src="/x.png" alt="chat">'],
		["1 < 2", "1 < 2 !"],
	];
	for (const [a, b] of same) assert.deepEqual(validateHtml(a, b), []);

	const different = [
		["<a>text</a>", "<a>text<a>", 2],
		['<a href="/a">a</a>', '<a href="/fr/a">a</a>', 2],
		['<img src="/x.png">', '<img src="/y.png">', 2],
		["<em>a</em>", "a", 2],
	];
	for (const [a, b, count] of different) {
		assert.equal(validateHtml(a, b).length, count, `${a} → ${b}`);
	}
});

test("the locale is matched without regard to case", async () => {
	const site = seed({ title: entry("Hello") }, { file: "pt-BR.json" });
	const result = await site.prepare({ locale: "PT-br" });
	assert.match(result.taskFile, /translation-task-pt-br\.json$/);
	await assert.rejects(site.prepare({ locale: "de" }), /No de\.json/);
});

test("the CLI reads the rosey config, prepares and merges", () => {
	const site = seed({ title: entry("Hello") });
	fs.mkdirSync(path.join(site.root, "i18n"));
	fs.renameSync(
		path.join(site.roseyDir, "locales"),
		path.join(site.root, "i18n/translations"),
	);
	fs.writeFileSync(
		path.join(site.root, "rosey.yml"),
		"locales: i18n/translations\n",
	);
	const run = (...args) =>
		spawnSync(process.execPath, [CLI, ...args], {
			cwd: site.root,
			encoding: "utf-8",
		});
	const taskFile = path.join(site.root, "i18n/.rcc/translation-task-fr.json");

	assert.equal(run("prepare-translations", "--locale", "fr").status, 0);
	const task = JSON.parse(fs.readFileSync(taskFile, "utf-8"));
	task.untranslated.title.value = "Bonjour";
	fs.writeFileSync(taskFile, JSON.stringify(task));
	const merged = run("merge-translations", "-l", "fr");
	assert.equal(merged.status, 0, merged.stderr);
	assert.match(merged.stdout, /Merged 1 translation/);

	assert.equal(run("prepare-translations").status, 1);
	assert.match(run("merge-translations", "--nope").stderr, /--nope/);
});

test("prepare won't replace a task file with unmerged translations", async () => {
	const site = seed({
		"home:new": entry("New text"),
		"home:more": entry("Read more"),
		"nav:more": entry("Read more", "Lire la suite"),
	});
	await site.prepare();
	await site.prepare(); // nothing filled in, and `reused` is as prepare left it

	site.fill({ reused: { "home:more": "En savoir plus" } });
	await assert.rejects(site.prepare(), /haven't been merged \(1\)/);
	site.fill({ untranslated: { "home:new": "Nouveau texte" } });
	await assert.rejects(site.prepare(), /haven't been merged \(2\)/);

	await site.prepare({ force: true });
	site.fill({});
	await site.prepare();

	fs.writeFileSync(site.taskFile, "{ broken");
	await assert.rejects(site.prepare(), /--force/);
});
