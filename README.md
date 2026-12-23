# Rosey CloudCannon Connector

Full documentation: **[rosey.cc](https://rosey.cc/)**

Edit and manage [Rosey](https://rosey.app/) translations in [CloudCannon](https://cloudcannon.com/): a Visual Editor locale switcher, plus commands for syncing locale files and preparing and merging translations.

The connector auto-detects all `data-rosey` tagged elements on the page, injects a floating locale switcher, and creates inline editors connected to your locale data files through CloudCannon's live editing API — no server-side conditionals or component refactoring required.

## Prerequisites

- A static site built with any SSG (Astro, Hugo, Eleventy, Jekyll, etc.) hosted on [CloudCannon](https://cloudcannon.com/)
- [Rosey](https://rosey.app/) v2 generating `base.json` from your built site
- Translatable elements tagged with `data-rosey` attributes
- CloudCannon Visual Editor enabled

> **No existing editing setup required.** The connector creates its own inline editors on every `data-rosey` element. Editable regions and Bookshop are compatible enhancements (the connector handles them automatically), not prerequisites.

## Install

```bash
npm install rosey-cloudcannon-connector
```

The package ships a **client-side injector** (auto-runs in the Visual Editor) and five **CLI commands**:

- `init`: set up Rosey and the connector on a site
- `write-locales`: sync the locale files with the built site
- `prepare-translations`: collect the text that needs translating into a task file
- `merge-translations`: put the finished translations back into the locale file
- `install-client`: copy the browser client into the build output

**Agent skills** for AI-assisted translation and setup are maintained separately in [CloudCannon/agent-skills](https://github.com/CloudCannon/agent-skills).

## Quick Start

The fastest way to get set up is with the `init` wizard. It installs dependencies, adds the Rosey steps to your `build` script, and configures `cloudcannon.config.yml` for you:

```bash
npx rosey-cloudcannon-connector init
```

Or skip all prompts in CI / agent workflows:

```bash
npx rosey-cloudcannon-connector init --yes --locales fr,de
```

After running `init`, you still need to:

1. **Tag translatable elements** with `data-rosey`:

```html
<h1 data-rosey="hero:title">Welcome to my site</h1>
```

2. **Import the script** in your layout:

```html
<script>
  if (window?.inEditorMode) {
    import("/_rcc/client.mjs").catch(console.error);
  }
</script>
```

On Astro and other bundled frameworks, import `rosey-cloudcannon-connector` instead. See [SSG Setup](https://rosey.cc/docs/ssg-setup/).

See the [init CLI reference](https://rosey.cc/docs/init/) for all the flags. To set things up yourself instead of running `init`, follow [Getting Started](https://rosey.cc/docs/).

## Data Attributes


| Attribute                    | Where                 | Purpose                                                                                          |
| ---------------------------- | --------------------- | ------------------------------------------------------------------------------------------------ |
| `data-rosey="{key}"`         | Translatable elements | Rosey translation key                                                                            |
| `data-rcc-ignore`            | Translatable elements | Opt out of locale switching                                                                      |
| `data-rosey-root="{prefix}"` | Any element           | Root namespace prefix (stops upward traversal)                                                   |
| `data-rosey-ns="{segment}"`  | Any element           | Namespace segment for its own key and child keys                                                 |
| `data-rcc`                   | Container element     | Set the snapshot boundary — use to include nav/footer in locale switching (defaults to `<main>`) |
| `data-rcc-exclude="de,es"`   | Container element     | Hide locales from the switcher on this page                                                      |
| `data-rcc-verbose`           | Any element           | Enable verbose console logging                                                                   |


The connector sets these itself while a translation is showing. Use them for styling only — see [Styling the locale view](https://rosey.cc/docs/configuration/#styling-the-locale-view).

| Attribute                         | Where             | Purpose                                |
| --------------------------------- | ----------------- | -------------------------------------- |
| `data-rcc-locale-active="{code}"` | `<html>`          | The locale showing                     |
| `data-rcc-translation-root`       | Snapshot boundary | The content being shown in that locale |

## AI-Powered Translation

`prepare-translations` collects the text that needs translating into a small task file, and `merge-translations` puts the finished translations back. An AI agent, a script or a person can fill in the file. For agent skills that guide the whole process, run `npx skills add CloudCannon/agent-skills --all`. See [AI-Powered Translation](https://rosey.cc/docs/ai-translation/).

## Stale Translation Detection

When source text changes after it was translated, the Visual Editor outlines the translation and shows a count on the locale switcher, so editors can update it or mark it as reviewed. See [Stale Translation Detection](https://rosey.cc/docs/stale-translations/).

## Already Using an i18n System?

If your site already uses Astro's built-in i18n, `astro-i18next`, `next-intl`, or another translation system, see the [migration guide](https://rosey.cc/docs/migrating-from-i18n/) for what changes and how to move to Rosey. There's also an agent skill (`make-site-multilingual`) with detailed step-by-step instructions — run `npx skills add CloudCannon/agent-skills --all` to add it to your project.

## Documentation

Hosted at [rosey.cc](https://rosey.cc/). The site source is in [`docs/`](docs) — an Eleventy site whose pages live in `docs/src/docs/`.

- **[Getting Started](https://rosey.cc/docs/)** — Full setup guide with complete examples
- **[Tagging Content](https://rosey.cc/docs/tagging-content/)** — How to tag elements and use namespacing
- **[SSG Setup](https://rosey.cc/docs/ssg-setup/)** — Loading the client in Eleventy, Hugo, Jekyll, Astro, and how `install-client` works
- **[Configuration](https://rosey.cc/docs/configuration/)** — Snapshot boundary, locale exclusion, CloudCannon config
- **[init CLI](https://rosey.cc/docs/init/)** — Setup wizard reference: every flag, what it detects, and what it writes
- **[write-locales CLI](https://rosey.cc/docs/write-locales/)** — CLI reference, programmatic API, locale file format
- **[prepare-translations & merge-translations CLI](https://rosey.cc/docs/translation-commands/)** — Collect the text that needs translating, and put the translations back
- **[AI-Powered Translation](https://rosey.cc/docs/ai-translation/)** — Using AI to translate locale files, and the agent skills for it
- **[External Integrations](https://rosey.cc/docs/integrations/)** — Machine translation APIs, TMS platforms, CI-driven translation, and custom middleware
- **[Stale Translation Detection](https://rosey.cc/docs/stale-translations/)** — Detecting and resolving out-of-date translations
- **[Split-by-Directory Translation](https://rosey.cc/docs/split-by-directory/)** — Translating body content via per-locale content collections alongside Rosey
- **[Incremental Translation](https://rosey.cc/docs/incremental-translation/)** — Strategies for translating your site progressively (fallback content, branching workflows)
- **[RTL Support](https://rosey.cc/docs/rtl-support/)** — Right-to-left language support (Arabic, Hebrew, Farsi, etc.)
- **[Troubleshooting](https://rosey.cc/docs/troubleshooting/)** — Fixes for common problems
- **[Migrating from an Existing i18n System](https://rosey.cc/docs/migrating-from-i18n/)** — Migration guide for sites using Astro i18n, astro-i18next, or other translation systems
- **[Migrating from v1](https://rosey.cc/docs/migration-from-v1/)** — Step-by-step guide for upgrading from RCC v1

## Feedback

Found a bug, hit a rough edge, or have a feature request? Please [open an issue](https://github.com/CloudCannon/rcc/issues). Where relevant, include your `rosey.{yml,yaml,json}` config, the CloudCannon build log, and steps to reproduce.

## Development

```bash
npm run build    # Build CJS + ESM output via tsup
npm run dev      # Watch mode
npm run biome    # Lint and format
npm test         # Unit tests + integration fixture builds
```

Unit tests (`npm run test:unit`) cover the pure locale/stale logic; the
integration suite (`npm run test:integration`) builds the Astro and
Eleventy+Bookshop fixtures against the local package. See
[`test/README.md`](test/README.md) for the layout and the manual Visual-Editor
checklist.

## License

MIT