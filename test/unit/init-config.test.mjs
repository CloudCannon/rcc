import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
	addLocalesToYaml,
	detectProject,
	removeSourceFromYaml,
} from "../../dist/internals.mjs";

const add = (yaml, locales = ["fr"]) =>
	addLocalesToYaml(yaml, locales, "rosey/locales");

const FR = "  locales_fr:\n    path: rosey/locales/fr.json\n";

test("prefixes paths with the removed source, keeping quotes and comments", () => {
	const before = `# Site config
source: src # the site

paths:
  static: ""
  uploads: 'uploads' # images
collections_config:
  posts:
    path: "posts" # blog
    schemas:
      default:
        path: .cloudcannon/schemas/post.md
    create:
      path: "[slug].md"
  pages: { path: pages, icon: home }
data_config:
  nav:
    path: data/nav.yml
file_config:
  - glob: "data/*.yml"
    _inputs:   {}
`;
	const after = `# Site config
paths:
  static: "src"
  uploads: 'src/uploads' # images
collections_config:
  posts:
    path: "src/posts" # blog
    schemas:
      default:
        path: .cloudcannon/schemas/post.md
    create:
      path: "[slug].md"
  pages: { path: src/pages, icon: home }
data_config:
  nav:
    path: src/data/nav.yml
file_config:
  - glob: "src/data/*.yml"
    _inputs:   {}
`;
	assert.equal(removeSourceFromYaml(before, "src"), after);
});

test("adds locales to a data_config block, leaving the rest untouched", () => {
	const before = `data_config:
    nav:   { path: data/nav.yml } # menu

    # Locales
    locales_de:
        path: rosey/locales/de.json

# Inputs
_inputs:
  a:   {type: text}
`;
	const after = `data_config:
    nav:   { path: data/nav.yml } # menu

    # Locales
    locales_de:
        path: rosey/locales/de.json
    locales_fr:
        path: rosey/locales/fr.json

# Inputs
_inputs:
  a:   {type: text}
`;
	assert.equal(add(before, ["de", "fr"]), after);
	assert.equal(add(after, ["de", "fr"]), after);
});

test("handles a missing, empty or inline data_config", () => {
	assert.equal(add(""), `data_config:\n${FR}`);
	assert.equal(add("a: 1"), `a: 1\ndata_config:\n${FR}`);
	assert.equal(add("data_config:\na: 1\n"), `data_config:\n${FR}a: 1\n`);
	assert.equal(add("data_config: {}\na: 1\n"), `data_config:\n${FR}a: 1\n`);
	assert.equal(
		add("data_config: { nav: { path: nav.yml } }\n"),
		"data_config: { nav: { path: nav.yml }, locales_fr: { path: rosey/locales/fr.json } }\n",
	);
});

test("handles missing final newlines, CRLF and commented-out entries", () => {
	const nav = "data_config:\n  nav:\n    path: nav.yml";
	assert.equal(add(nav), `${nav}\n${FR}`);
	const crlf = `${nav}\n`.replaceAll("\n", "\r\n");
	assert.equal(add(crlf), crlf + FR.replaceAll("\n", "\r\n"));
	assert.equal(
		add(`${nav}\n  # old:\n  #   path: old.yml\na: 1\n`),
		`${nav}\n${FR}  # old:\n  #   path: old.yml\na: 1\n`,
	);
	assert.equal(add("data_config: {} # none\n"), `data_config: # none\n${FR}`);
	assert.equal(add("{}\n"), `data_config:\n${FR}`);
});

test("only data_config entries count as existing locales", () => {
	const inputs = "_inputs:\n  locales_fr:\n    type: text\n";
	assert.equal(add(inputs), `${inputs}data_config:\n${FR}`);
	const quoted = 'data_config:\n  "locales_fr":\n    path: x.json\n';
	assert.equal(add(quoted), quoted);
});

test("refuses to edit invalid YAML", () => {
	assert.throws(() => add("a: [1\nb: 2\n"), /YAML/);
	assert.throws(() => removeSourceFromYaml("a: [1\n", "src"), /YAML/);
});

test("detects source with quotes and comments", () => {
	for (const line of ["source: src # x", 'source: "src"', "source: 'src'"]) {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rcc-src-"));
		fs.writeFileSync(path.join(dir, "cloudcannon.config.yml"), `${line}\n`);
		assert.equal(detectProject(dir).ccSource, "src", line);
	}
});
