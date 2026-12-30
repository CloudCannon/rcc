# Changelog

All notable changes to the Rosey CloudCannon Connector are documented here.

## v2.1.0 (Unreleased)

### Rosey runs in your build script

`init` now adds Rosey to the `build` script in `package.json`, instead of writing
`.cloudcannon/postbuild`. Local builds are translated too, so they match what
CloudCannon builds.

Existing hooks keep working. To move, see
[Moving from a postbuild hook](https://rosey.cc/docs/init/#moving-from-a-postbuild-hook).
Remove the Rosey commands from the hook when you do, or the site is translated
twice.

If you keep the hook, add `rm -rf ./_untranslated_site` before the `mv`:

```bash
rm -rf ./_untranslated_site
mv ./dist ./_untranslated_site
```

Without it, a second build in the same folder puts the new site inside the old
copy, and Rosey builds from the old one.

### Added

- **`prepare-translations` and `merge-translations`.** The first collects the
  entries of a locale file that need translating into a small task file. An AI
  agent, a script or a person fills in the values, and the second puts them back.
  Neither translates anything itself. See
  [prepare-translations & merge-translations](https://rosey.cc/docs/translation-commands/).
- **`_kept_original`.** `merge-translations` adds this to an entry whose
  translation is deliberately the same as the original, such as a brand name, so
  it isn't offered again until its source changes.
- **Translation fields.** Text that can't be edited on the page, such as a
  `<title>` or alt text, can be translated in its own content field. A component
  puts the field's values on the element as `data-rosey-value` or
  `data-rosey-value-attrs`, and `write-locales` copies them into the locale files,
  labelled `_from_field`. See
  [Text with its own translation field](https://rosey.cc/docs/write-locales/#text-with-its-own-translation-field).
- **`data-rcc-locale-active` carries the locale code**, such as
  `<html data-rcc-locale-active="fr">`, so CSS can target one language. It and
  `data-rcc-translation-root` are now documented. See
  [Styling the locale view](https://rosey.cc/docs/configuration/#styling-the-locale-view).
- **A spinner on the locale switcher** while a language loads. The language options
  are greyed out until it's ready, and the button animates when it is. The menu
  and button also have small animations, which are off with reduced motion.
- **`--version`** prints the installed version.
- **A console warning when a page has no `<main>` or `data-rcc` element.** The
  locale switcher doesn't appear on these pages, and nothing said why.

### Changed

- **`init` no longer offers to add a Locales collection.** `--collection` and
  `--no-collection` are ignored without an error. You can still
  [add one by hand](https://rosey.cc/docs/configuration/#editing-locale-files-as-a-collection).
- **`--rosey-dir` and `--build-dir`** are the folder flags in every command, as in
  `init`. `write-locales` and `install-client` still accept `--source` and
  `--dest`, so existing postbuilds keep working.
- **Unknown flags are an error** in `init`, `write-locales` and `install-client`,
  which ignored them. `--flag=value` works too. Check your postbuild if it passes
  a flag the command doesn't list in `--help`.
- **`write-locales` stops if the build folder doesn't exist**, as `install-client`
  does. It created the folder and put the locale manifest there.
- **`init` only changes the lines it needs to** in a YAML CloudCannon config. If it
  can't edit the file safely, it leaves it alone and prints what to add.
- `init` links to the [SSG Setup](https://rosey.cc/docs/ssg-setup/) page in its
  next steps.
- The [`init` docs](https://rosey.cc/docs/init/) say to move steps that read the
  finished site, such as Pagefind, below the Rosey commands.

### Fixed

- **Keys on elements with their own root or namespace.** The Visual Editor ignored
  `data-rosey-root` or `data-rosey-ns` in some positions, such as on the
  `data-rosey` element itself, so it looked for a different key from the one Rosey
  generated. It now resolves keys as Rosey does.
- **Slow locale switches.** On a page with a lot of editable text, each switch took
  longer than the last, up to 30 seconds or more. CloudCannon leaves text editor
  toolbars on the page when their editors go, and they slow down creating new ones.
  The connector now hides their container while no toolbar is showing.
- **Edits made while a locale is still loading** showed on the page but weren't
  saved. They're now saved when loading finishes.
- **Site styles changing the locale switcher.** A site rule such as
  `button { padding: 1rem !important }` no longer affects it, and its text stays
  readable on dark sites.
- **Dragging the locale switcher quickly** over an image or link stopped partway.
- **Empty elements** no longer get a yellow outline in the locale view.
- **`locales` and `base` in the Rosey config.** The commands and `init` only worked
  with a folder named `locales` that had `base.json` beside it. They now use the
  same paths as Rosey. If you pass `--base` to `rosey generate`, set `base` in the
  config too.
- **A locale file that isn't valid JSON** was replaced with the source text, losing
  its translations. `write-locales` now stops with an error and leaves the file
  alone.
- **JSON CloudCannon configs.** `write-locales` warned that `data_config` entries
  were missing when they were there.
- **Capitals in locale codes.** `pt-BR` was saved as `pt-br.json` from `--locales`
  and `pt-BR.json` from the Rosey config. Both now use the existing file, or
  create a lowercase one. `init` does the same.
- **A Rosey config with a syntax error** was ignored without saying so. The
  commands now print a warning.
- **YAML in the Rosey config.** A comment after a list item, such as
  `- fr # French`, was read as part of the locale code.
- **YAML in `init`:**
  - Quoted paths came out broken when `init` removed `source`, and paths nested
    inside a collection's settings were changed too.
  - An inline `data_config: {}` led to a second `data_config` being added.
  - A `source` with a comment after it wasn't detected.
  - A `locales_<code>` key elsewhere in the file made `init` skip that locale.

## v2.0.1 (August 6, 2026)

### Fixed

- **False stale flags on multi-block source.** The live stale signal compares the
  page's visible text against the reviewed source, but took that text without
  materializing block boundaries — so Rosey's `</p>\n<p>` read as "One. Two."
  while CloudCannon's `</p><p>` read as "One.Two.". Any translation whose source
  spans more than one block (paragraphs, list items, table cells) was flagged out
  of date on every load, and the "Source change" diff showed the two sentences
  welded into one word. Block tags are now spaced out before the markup is
  stripped, so both serializations produce the same text. The stale panel's row
  labels were welding the same way and are fixed with it.

### Changed

- **Locale files now converge on one serialization.** Rosey writes `base.json`
  from the built page; CloudCannon's editor re-serializes from its own model. Both
  used to end up in locale files — `_base_original` from Rosey, `original` from
  whichever wrote last — leaving the build signal to bridge the difference with an
  ever-growing set of rules. Two changes keep them apart: marking a translation
  reviewed now records the last build's source rather than the page's markup
  (falling back to the page only when the source changed in the same session, the
  one case nothing else has recorded), and `write-locales` rewrites an `original`
  that says the same thing as the current source into the build's own form. Only
  the review anchor moves — `value` is never touched — and the build log reports
  the count as `N healed`.
- The rules describing how the two serializers differ now live in one module
  (`src/serializer-noise.ts`) shared by the client and the CLI, instead of being
  restated per comparison.

## v2.0.0 (August 6, 2026)

Ground-up rewrite. The connector is now a client-side Visual Editor plugin that
creates inline translation editors on the page, replacing v1's build-time YAML
generator feeding CloudCannon's Data Editor. Build-time tooling collapses to a
single `write-locales` CLI over flat JSON locale files.

- Upgrading from v1? → [Migrating from v1](https://rosey.cc/docs/migration-from-v1/)
- New install? → [Getting Started](https://rosey.cc/docs/)

### Breaking changes

Ordered by what you touch to upgrade.

1. **Postbuild pipeline** — new command sequence. `tag` is gone, `write-locales`
   replaces `generate`, and `rosey build` now needs `--exclusions "\.(html?)$"`
   so JSON assets (`_rcc/locales.json`, `_cloudcannon/info.json`) pass through.
2. **Configuration** — `rosey/rcc.yaml` is gone. Config now lives in
   `cloudcannon.config.yml` (`data_config` entries) and `data-rcc-*` HTML
   attributes.
3. **CloudCannon collection** — the `translations` collection pointing at YAML
   is replaced by `data_config` entries pointing at locale JSON. A browsable
   sidebar collection is now optional (`--collection` on `init`).
4. **Translation format** — YAML in `rosey/translations/` replaced by flat JSON
   in `rosey/locales/`. Each entry stores `original`, `value`, and
   `_base_original`.
5. **Templates** — `data-rosey-tagger` no longer exists; add `data-rosey`
   attributes directly.
6. **Package exports** — `rosey-cloudcannon-connector/utils` (`generateRoseyId`)
   removed; `rosey-cloudcannon-connector/write-locales` added.
7. **CLI commands** — `generate`, `tag`, and `generate-config` replaced by
   `write-locales`, `install-client`, and `init`.
8. **Editing model** — form-based Data Editor editing replaced by inline Visual
   Editor editing with a floating locale switcher.

### Added

#### Editing experience

- **Inline Visual Editor editing** — ProseMirror editors on every `data-rosey`
  element, wired to locale data files through CloudCannon's JS API. No editable
  regions or Bookshop required.
- **Floating locale switcher** — draggable FAB with a popover menu for switching
  locales and returning to the original. Position persists across sessions.
- **Stale translation detection** — source text that changed since a translation
  was last acknowledged gets a grey-and-yellow dashed outline, a count badge on the FAB,
  and a panel for resolving items individually or in bulk. Combines a build-time
  signal (`_base_original` vs `original`) with a live in-editor signal, so an
  in-session source edit flags affected translations before any rebuild. See
  [Stale Translations](https://rosey.cc/docs/stale-translations/).
- **Missing-entry handling** — elements with no locale entry yet stay editable,
  falling back to the source text. The first edit writes a new entry and seeds
  `_base_original`, so stale detection works without waiting for a build.

#### CLI and build pipeline

- **`init` setup wizard** — configures the full Rosey + RCC stack in one command:
  installs deps, creates the postbuild script, updates `cloudcannon.config.yml`.
  Interactive, or headless (`--yes --locales fr,de`) for CI and agent workflows.
- **`write-locales` CLI** — reads Rosey's `base.json` and creates/updates locale
  JSON. `--dest` emits the runtime manifest; `--keep-unused` preserves old keys
  during migration; locales are auto-detected from existing files when
  `--locales` is omitted. See [write-locales](https://rosey.cc/docs/write-locales/).
- **`install-client` CLI** — copies the browser client to `_rcc/client.mjs` in your
  build output, so any SSG can load it from a URL. It runs after the site build, so
  no generator needs build configuration for it. Build dir resolves like
  `write-locales` (`--dest`, else `ROSEY_SOURCE`, else the Rosey config's
  `source:`); independent of it, so sites running their own locale middleware still
  get the client. `init` omits the step on frameworks that bundle layout scripts
  (Astro, Next, Nuxt, SvelteKit, Gatsby), where the bare specifier resolves.
  See [SSG Setup](https://rosey.cc/docs/ssg-setup/).
- **`/_rcc/locales.json` manifest** — runtime locale discovery from a build-time
  manifest, so no HTML attributes are needed to detect locales.
- **Composable postbuild pipeline** — one set of files and one `write-locales`
  step, so you can run your own middleware before or after it, or replace it
  entirely. See [External Integrations](https://rosey.cc/docs/integrations/).

#### Attributes

- **`data-rcc`** — sets the snapshot boundary to include nav/footer in locale
  switching (defaults to `<main>` if absent).
- **`data-rcc-exclude`** — comma-separated locale codes to hide from the switcher
  on a per-page basis.
- **`data-rcc-ignore`** — opts individual elements out of locale switching.
- **`data-rcc-verbose`** — enables verbose console logging for debugging.

#### Compatibility

- **Bookshop** — strips live-editing comments from the locale clone, pauses
  Bookshop's update cycle during locale view, and recovers `data-cms-bind`
  overlays on restore.
- **Editable regions** — prescans input config from existing CloudCannon editable
  regions and inherits toolbar settings for translation editors.
- **Zero runtime dependencies** — devDependencies only.

#### Documentation

- Getting started, tagging content, configuration, stale translations,
  split-by-directory, AI translation, incremental translation, RTL support,
  known issues, and migration from v1 and from other i18n systems.

### Removed

- **`tag` CLI and `data-rosey-tagger`** → add `data-rosey` attributes directly.
  See [Tagging Content](https://rosey.cc/docs/tagging-content/).
- **`generate` and `generate-config` CLI commands** → `write-locales` and `init`.
- **`generateRoseyId` utility (`/utils` export)** → use static, descriptive keys.
  v2's stale detection makes content-derived keys unnecessary.
- **YAML translation file generation** → flat JSON locale files.
- **`rcc.yaml` config file** → `cloudcannon.config.yml` and `data-rcc-*`
  attributes.
- **Built-in Smartling integration** → no bundled translation service. Any
  service (Smartling, DeepL, Google Translate, AI) plugs in as your own postbuild
  step reading and writing the same locale JSON. v2's single-format pipeline
  makes this substantially less work than v1's multi-step chain. See
  [External Integrations](https://rosey.cc/docs/integrations/).
- **`namespace_pages` config** → shared translations use consistent
  `data-rosey-root` / `data-rosey-ns` attributes in a single locale file.
- **Staging-to-production workflow** → v2 needs no separate staging site; the
  single-site setup covers all cases (with a root redirect page if desired).
- **`input_lengths`, `markdown_keys`, `see_on_page_comment`, `git_history_link`
  config options** → not applicable to inline visual editing.
- **Bundled agent skills** → skills are maintained in
  [CloudCannon/agent-skills](https://github.com/CloudCannon/agent-skills) rather
  than shipped in this package. Add them with
  `npx skills add CloudCannon/agent-skills --all`. See
  [AI Translation](https://rosey.cc/docs/ai-translation/).

---

## v1.x (legacy)

v1's source and commit history are preserved at the
[`v1.2.2`](https://github.com/CloudCannon/rcc/tree/v1.2.2) tag. Entries are
preserved below for continuity — both versions share the npm package name
`rosey-cloudcannon-connector`.

### v1.2.2 (October 7, 2025)

- Fixed bug where the `index.yaml` translation file was incorrectly being archived.

### v1.2.1 (October 7, 2025)

- Fixed bug where the `index.html` YAML translation file was incorrectly named `index.html` instead of `index.yaml`.

### v1.2.0 (October 7, 2025)

- Added customizable markdown keys in config.
- Added config option `index_html_pages_only` for pages built at e.g. `about.html` instead of `about/index.html`.
- Remove translation files that only contain IDs that have been removed from the built site.
- Fixed bug where cleared translations don't always update the `locale.json` file.
- Added automatic config migrator for configs missing new keys.
