import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../../dist/cli/index.js", import.meta.url));

function site(files = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "rcc-cli-"));
	const all = {
		"package.json": JSON.stringify({
			dependencies: { rosey: "*", "rosey-cloudcannon-connector": "*" },
		}),
		"rosey/base.json": JSON.stringify({
			version: 2,
			keys: { title: { original: "Hello", value: null, pages: {}, total: 1 } },
		}),
		"dist/index.html": "<p>Hello</p>",
		...files,
	};
	for (const [file, text] of Object.entries(all)) {
		fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
		fs.writeFileSync(path.join(root, file), text);
	}
	const run = (...args) =>
		spawnSync(process.execPath, [CLI, ...args], {
			cwd: root,
			encoding: "utf-8",
		});
	return {
		run,
		exists: (file) => fs.existsSync(path.join(root, file)),
		list: (dir) => fs.readdirSync(path.join(root, dir)),
		read: (file) => fs.readFileSync(path.join(root, file), "utf-8"),
	};
}

test("every command rejects an unknown flag before changing anything", () => {
	const { run, exists } = site();
	for (const args of [
		["write-locales", "--build-dir", "dist", "--locales", "fr"],
		["install-client", "--build-dir", "dist"],
		["init", "--yes", "--locales", "fr"],
	]) {
		const result = run(...args, "--dry-run");
		assert.equal(result.status, 1, args[0]);
		assert.match(result.stderr, /--dry-run/);
	}
	assert.ok(!exists("dist/_rcc"));
	assert.ok(!exists("rosey/locales"));
	assert.ok(!exists(".cloudcannon"));
});

test("write-locales takes --flag=value, and not a flag as a value", () => {
	const { run, exists } = site();
	assert.equal(
		run("write-locales", "--build-dir=dist", "--locales=FR").status,
		0,
	);
	assert.ok(exists("rosey/locales/fr.json"));
	assert.equal(run("write-locales", "--build-dir", "--keep-unused").status, 1);
	assert.ok(!exists("--keep-unused"));
});

test("--source and --dest are aliases of --rosey-dir and --build-dir", () => {
	const { run, exists } = site({
		"i18n/base.json": JSON.stringify({ version: 2, keys: {} }),
	});
	const old = ["--source", "i18n", "--dest", "dist"];
	assert.equal(run("write-locales", ...old, "-l", "fr").status, 0);
	assert.ok(exists("i18n/locales/fr.json"));
	assert.ok(exists("dist/_rcc/locales.json"));
	assert.equal(run("install-client", "-d", "dist").status, 0);
	assert.ok(exists("dist/_rcc/client.mjs"));
});

test("init --no-write-locales leaves the locale step to your own script", () => {
	const { run, read } = site();
	const { stdout } = run("init", "-y", "-l", "fr", "--no-write-locales");
	const { scripts } = JSON.parse(read("package.json"));
	assert.ok(!("rosey:locales" in scripts));
	assert.doesNotMatch(scripts.rosey, /rosey:locales/);
	assert.match(stdout, /your own locale script/);
});

test("init accepts the collection flags, which do nothing", () => {
	const { run, exists } = site();
	const result = run("init", "-y", "-l", "fr", "--no-collection");
	assert.equal(result.status, 0, result.stderr);
	assert.ok(exists("cloudcannon.config.yml"));
});

const pkgJson = (scripts, indent = 2) =>
	`${JSON.stringify(
		{
			scripts,
			dependencies: { rosey: "*", "rosey-cloudcannon-connector": "*" },
		},
		null,
		indent,
	)}\n`;

test("init chains Rosey onto the build script once", () => {
	const { run, read, exists } = site({
		"package.json": pkgJson({ build: "eleventy" }, "\t"),
	});
	run("init", "-y", "-l", "fr");
	const first = read("package.json");
	const { scripts } = JSON.parse(first);
	assert.equal(scripts.build, "eleventy && npm run rosey");
	assert.match(first, /^\t"scripts"/m);
	assert.ok(first.endsWith("}\n"));
	assert.ok(!exists(".cloudcannon"));

	// A changed option is reported, and the script is left alone.
	const { stdout } = run("init", "-y", "-l", "fr,de");
	assert.equal(read("package.json"), first);
	assert.match(stdout, /"rosey:locales": .*--locales fr,de/);
});

test("init uses the site's package manager in the chain", () => {
	const { run, read } = site({
		"package.json": pkgJson({ build: "eleventy" }),
		"bun.lock": "",
	});
	run("init", "-y", "-l", "fr");
	const { scripts } = JSON.parse(read("package.json"));
	assert.equal(scripts.build, "eleventy && bun run rosey");
	assert.match(scripts.rosey, /^bun run rosey:generate && /);
});

test("init says where to chain Rosey when there is no build script", () => {
	const { run, read } = site({
		"package.json": pkgJson({ generate: "nuxt generate" }),
	});
	const { stdout } = run("init", "-y", "-l", "fr");
	const { scripts } = JSON.parse(read("package.json"));
	assert.ok(scripts.rosey);
	assert.ok(!("build" in scripts));
	assert.match(stdout, /No `build` script found/);
});

test("init leaves package.json alone when a postbuild hook runs Rosey", () => {
	const files = {
		"package.json": pkgJson({ build: "eleventy" }),
		".cloudcannon/postbuild": "npx rosey generate --source dist\n",
	};
	const { run, read } = site(files);
	const { stdout } = run("init", "-y", "-l", "fr");
	for (const [file, text] of Object.entries(files)) {
		assert.equal(read(file), text);
	}
	assert.match(stdout, /postbuild already runs Rosey/);
});

for (const [name, file, text] of [
	["JSON", "cloudcannon.config.json", '{"data_config":{"locales_fr":{}}}'],
	["YAML", "cloudcannon.config.yml", "data_config:\n  locales_fr:\n"],
]) {
	test(`write-locales finds data_config entries in ${name}`, () => {
		const { run } = site({ [file]: text });
		const { stderr } = run("write-locales", "-b", "dist", "-l", "fr,de");
		assert.match(stderr, /locales_de/);
		assert.doesNotMatch(stderr, /locales_fr/);
	});
}

test("an existing locale file keeps its case, and a new one is lowercase", () => {
	const { run, read, list } = site({
		"rosey.yml": "source: dist\nlanguages: [PT-br, en-GB]\n",
		"rosey/locales/pt-BR.json": "{}",
	});
	for (const args of [[], ["--locales", "pt-BR,en-GB,en-gb"]]) {
		assert.equal(run("write-locales", ...args).status, 0);
		assert.deepEqual(list("rosey/locales").sort(), [
			"en-gb.json",
			"pt-BR.json",
		]);
		assert.deepEqual(JSON.parse(read("dist/_rcc/locales.json")).locales, [
			"pt-BR",
			"en-gb",
		]);
	}
	assert.equal(run("init", "--yes").status, 0);
	const config = read("cloudcannon.config.yml");
	assert.match(config, /locales_pt-BR:\n +path: rosey\/locales\/pt-BR\.json/);
	assert.match(config, /locales_en-gb:/);
});

test("--version prints the package version", () => {
	const pkg = new URL("../../package.json", import.meta.url);
	const { version } = JSON.parse(fs.readFileSync(pkg, "utf-8"));
	assert.equal(site().run("--version").stdout.trim(), version);
});

test("a Rosey config that can't be parsed is reported", () => {
	for (const file of ["rosey.yml", "rosey.json"]) {
		const { run } = site({ [file]: "{ source: [dist" });
		const { status, stderr } = run("write-locales", "-b", "dist", "-l", "fr");
		assert.equal(status, 0);
		assert.ok(stderr.includes(`Could not read ${file}`), stderr);
	}
});

test("merge only asks for values when some are blank", () => {
	const task = (value) => ({
		"rosey/locales/fr.json": "{}",
		"rosey/.rcc/translation-task-fr.json": JSON.stringify({
			untranslated: { gone: { original: "Hello", value } },
		}),
	});
	const merge = (value) =>
		site(task(value)).run("merge-translations", "-l", "fr").stdout;
	assert.match(merge(""), /Fill in each/);
	assert.doesNotMatch(merge("Bonjour"), /Fill in each/);
});
