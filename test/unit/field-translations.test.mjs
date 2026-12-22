import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { writeLocales } from "../../dist/write-locales.mjs";

function seed({ base, fr = {}, pages }) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "rcc-fields-"));
	const roseyDir = path.join(root, "rosey");
	const dest = path.join(root, "dist");
	const keys = Object.fromEntries(
		Object.entries(base).map(([key, original]) => [
			key,
			{ original, value: null, pages: {}, total: 1 },
		]),
	);
	fs.mkdirSync(path.join(roseyDir, "locales"), { recursive: true });
	fs.mkdirSync(path.join(dest, "blog"), { recursive: true });
	fs.writeFileSync(
		path.join(roseyDir, "base.json"),
		JSON.stringify({ version: 2, keys }),
	);
	const localePath = path.join(roseyDir, "locales", "fr.json");
	fs.writeFileSync(localePath, JSON.stringify(fr));
	for (const [name, html] of Object.entries(pages)) {
		fs.writeFileSync(path.join(dest, name), html);
	}
	return {
		run: (options = {}) =>
			writeLocales({ roseyDir, dest, locales: ["fr"], ...options }),
		entries: () => JSON.parse(fs.readFileSync(localePath, "utf-8")),
		page: (name = "index.html") =>
			fs.readFileSync(path.join(dest, name), "utf-8"),
	};
}

const title = (fr) =>
	`<h1 data-rosey="title" data-rosey-value='${JSON.stringify({ fr })}'>Hello</h1>`;

const fromField = (source, value) => ({
	original: source,
	value,
	_base_original: source,
	_from_field: true,
});

async function captureWarnings(t, fn) {
	const warn = t.mock.method(console, "warn", () => {});
	await fn();
	return warn.mock.calls.map((call) => call.arguments.join(" ")).join("\n");
}

test("a filled field wins and marks the entry reviewed", async () => {
	const site = seed({
		base: { title: "Hello" },
		fr: {
			title: {
				original: "Old",
				value: "Ancien",
				_base_original: "Old",
				note: "kept",
			},
		},
		pages: { "index.html": title("Bonjour") },
	});
	await site.run();
	assert.deepEqual(site.entries().title, {
		...fromField("Hello", "Bonjour"),
		note: "kept",
	});
});

test("an empty field shows the source for new, untranslated and labelled entries", async () => {
	const cases = [
		{},
		{ title: { original: "Old", value: "Old", _base_original: "Old" } },
		{ title: fromField("Hello", "Bonjour") },
	];
	for (const fr of cases) {
		const site = seed({
			base: { title: "Hello" },
			fr,
			pages: { "index.html": title("") },
		});
		await site.run();
		assert.deepEqual(site.entries().title, fromField("Hello", "Hello"));
	}
});

test("an empty field keeps an unlabelled translation and warns", async (t) => {
	const site = seed({
		base: { title: "Hello" },
		fr: {
			title: { original: "Old", value: "Bonjour", _base_original: "Old" },
		},
		pages: { "index.html": title("") },
	});
	const warnings = await captureWarnings(t, () => site.run());
	assert.deepEqual(site.entries().title, {
		original: "Old",
		value: "Bonjour",
		_base_original: "Hello",
	});
	assert.match(warnings, /title: "Bonjour"/);
});

test("the label goes once a key is no longer marked", async () => {
	const site = seed({
		base: { title: "Hello" },
		fr: { title: fromField("Hello", "Bonjour") },
		pages: { "index.html": '<h1 data-rosey="title">Hello</h1>' },
	});
	await site.run();
	assert.deepEqual(site.entries().title, {
		original: "Hello",
		value: "Bonjour",
		_base_original: "Hello",
	});
});

test("an empty source takes a filled field and is pruned once the field is empty", async () => {
	const filled = seed({
		base: { title: "" },
		pages: { "index.html": title("Bonjour") },
	});
	await filled.run();
	assert.equal(filled.entries().title.value, "Bonjour");

	const emptied = seed({
		base: { title: "" },
		fr: filled.entries(),
		pages: { "index.html": title("") },
	});
	await emptied.run();
	assert.deepEqual(emptied.entries(), {});
});

test("resolves roots, namespaces, attribute keys, templates and the separator", async () => {
	const site = seed({
		base: {
			"home|card||title": "Hello",
			"own|title": "Hello",
			"home|card|alt": "A cat",
		},
		pages: {
			"index.html": `<main data-rosey-root="home"><template><div data-rosey-ns="card">
				<div data-rosey-ns="">${title("Un")}</div>
				<h2 data-rosey-root="own" data-rosey="title" data-rosey-value='{"FR":"Deux"}'>Hello</h2>
				<img alt="A cat" data-rosey-attrs-explicit='{"alt":"alt"}' data-rosey-value-attrs="{&quot;alt&quot;:{&quot;fr&quot;:&quot;Un chat&quot;}}">
			</div></template></main>`,
		},
	});
	await site.run({ separator: "|" });
	const values = Object.fromEntries(
		Object.entries(site.entries()).map(([key, entry]) => [key, entry.value]),
	);
	assert.deepEqual(values, {
		"home|card||title": "Un",
		"own|title": "Deux",
		"home|card|alt": "Un chat",
	});
});

test("strips only the markers, leaving the rest of the page byte for byte", async () => {
	const page = (marker) =>
		`\uFEFF<!doctype html>\r\n<P  class=x data-rosey=title${marker}>Hello</P>\r\n` +
		"<script>const s = \" data-rosey-value='{}'\";</script>\r\n<p>é &amp; 😀";
	const site = seed({
		base: { title: "Hello" },
		pages: {
			"index.html": page(` data-rosey-value='{"fr":"Bonjour"}'`),
			"blog/index.html": page(""),
		},
	});
	await site.run();
	assert.equal(site.page(), page(""));
	assert.equal(site.page("blog/index.html"), page(""));
});

test("warns when a shared key has different values", async (t) => {
	const site = seed({
		base: { title: "Hello" },
		pages: {
			"blog/index.html": title("Bonjour"),
			"index.html": title("Salut"),
		},
	});
	const warnings = await captureWarnings(t, () => site.run());
	assert.match(warnings, /fr: title/);
	assert.equal(site.entries().title.value, "Salut");
});

test("a bad marker fails before anything is written", async () => {
	const marker = `data-rosey-value='{"fr":"x"}'`;
	const cases = [
		[`<p data-rosey="missing" ${marker}>x</p>`, /"missing" is not in base/],
		[`<p ${marker}>x</p>`, /without a named data-rosey key/],
		[`<p data-rosey="" ${marker}>x</p>`, /without a named data-rosey key/],
		[`<p data-rosey="title" data-rosey-value="{">x</p>`, /must be a JSON/],
		[
			`<img alt="x" data-rosey-value-attrs='{"alt":{"fr":"x"}}'>`,
			/no data-rosey-attrs-explicit key for "alt"/,
		],
		[
			`<div data-rosey="title"><b data-rosey="title" ${marker}>x</b></div>`,
			/inside an element with its own data-rosey/,
		],
	];
	for (const [html, message] of cases) {
		const page = title("Bonjour") + html;
		const site = seed({
			base: { title: "Hello" },
			pages: { "index.html": page },
		});
		await assert.rejects(site.run(), message);
		assert.deepEqual(site.entries(), {});
		assert.equal(site.page(), page);
	}
});
