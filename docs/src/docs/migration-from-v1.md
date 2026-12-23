---
_schema: docs
permalink: /docs/migration-from-v1/
title: "Migrating from v1"
layout: layouts/page.html
eleventyNavigation:
  key: "Migrating from v1"
  order: 1
tags: "migrating"
SEO_options:
  title:
  image:
  description:
draft: false
---
This guide covers upgrading from RCC v1 (form-based YAML editing in CloudCannon's Data Editor) to v2 (inline editing in the Visual Editor). The two versions use the same npm package name (`rosey-cloudcannon-connector`) but the workflow is fundamentally different.

## What changed


| Aspect                        | v1                                                | v2                                                 |
| ----------------------------- | ------------------------------------------------- | -------------------------------------------------- |
| **Editing interface**         | Form-based Data Editor (YAML files)               | Inline Visual Editor with locale switcher          |
| **Translation format**        | YAML files in `rosey/translations/`               | JSON files in `rosey/locales/`                     |
| **Configuration**             | `rosey/rcc.yaml`                                  | `data_config` entries in `cloudcannon.config.yml`  |
| **Locale discovery**          | `locales` array in `rcc.yaml`                     | `/_rcc/locales.json` manifest (auto-generated)     |
| **Stale detection**           | None                                              | Built-in (dashed outlines, resolve panel)         |
| **Client-side script**        | None                                              | Injector with floating locale switcher             |
| **Auto-tagger**               | `data-rosey-tagger` attribute + `tag` CLI command | Removed                                            |
| **`generateRoseyId` utility** | Exported from `rosey-cloudcannon-connector/utils` | Removed                                            |
| **Smartling integration**     | Built-in                                          | Removed — write your own build step                |
| **Build commands**            | `tag` + `generate` + `rosey build`                | `rosey generate` + `write-locales` + `rosey build` |
| **CloudCannon collection**    | `translations` collection with YAML files         | `data_config` entries for locale JSON files        |
| **Staging site**              | Separate staging-to-production workflow           | Not needed — single site covers all cases          |

For the complete itemised list of what was added and removed, see the [changelog](https://github.com/CloudCannon/rcc/blob/main/CHANGELOG.md). The steps below cover everything you need to *do*.

Two notes before you start:

- **Machine translation.** v2 bundles no translation service. Because everything now lives in one JSON format, plugging one in is a standalone build step that reads and writes `rosey/locales/*.json` — see [External Integrations](/docs/integrations/). Smartling users will need to port their integration, but it's a smaller job than v1's multi-step chain.
- **Staging sites.** If you ran the v1 staging-to-production split, you can decommission the staging site once the migration is verified.

## Migration steps

### 1. Save existing translations

Before migrating, make sure all translations are saved and up to date. Run a final v1 build to ensure `rosey/locales/*.json` files are current — these contain your actual translations and you'll want to preserve them.

### 2. Move Rosey into your build script

Delete these v1 commands from `.cloudcannon/postbuild`, and the file itself if nothing is left:

```bash
#!/usr/bin/env bash
npx rosey-cloudcannon-connector tag --source dist
npx rosey generate --source dist
npx rosey-cloudcannon-connector generate
mv ./dist ./untranslated_site
npx rosey build --source untranslated_site --dest dist --default-language-at-root
```

Then add the v2 scripts to `package.json`, as shown in [Getting Started: Step 4](/docs/#step-4-add-rosey-to-your-build). They also run in local builds, so the site is translated there too.

### 3. Update `cloudcannon.config.yml`

Replace the `translations` collection with `data_config` entries for each locale:

**v1:**

```yaml
collections_config:
  translations:
    path: rosey
    icon: translate
    disable_url: true
    disable_add: true
    disable_add_folder: true
    glob:
      - rcc.yaml
      - 'translations/**'
    _inputs:
      urlTranslation:
        type: text
        comment: Provide a translated URL...
```

**v2:**

```yaml
data_config:
  locales_fr:
    path: rosey/locales/fr.json
  locales_de:
    path: rosey/locales/de.json
```

Add one entry per locale. The key must follow the `locales_{code}` naming convention.

If you had `collection_groups` referencing `translations`, remove that entry too.

### 4. Add the client-side script

v2 adds a script to your layout, which shows the locale switcher in the Visual Editor. Add it as shown in [Getting Started: Step 2](/docs/#step-2-import-the-script-in-your-layout).

Only text inside `<main>` can be translated in the Visual Editor by default. To include your header and footer, put `data-rcc` on an element that wraps them and `<main>`. See [Snapshot boundary](/docs/configuration/#snapshot-boundary).

### 5. Clean up v1 artifacts

Remove files and config that v2 doesn't use:

- **Delete `rosey/rcc.yaml`** — configuration now lives in `cloudcannon.config.yml`
- **Delete `rosey/translations/`** — the YAML translation files are replaced by locale JSON files
- **Delete Smartling config and files** if you used the Smartling integration (`smartling-translations/`, `outgoing-smartling-translations.json`)
- **Keep `*.urls.json` files** (`base.urls.json`, `locales/*.urls.json`) — these are native Rosey URL translation files, not RCC artifacts. Rosey uses them at build time to generate translated URL paths. v1 exposed them for editing through the `translations` collection; the connector does not provide a visual UI for URL translations, but you can expose them as a CloudCannon collection for form-based editing — see [Configuration: URL translation files](/docs/configuration/#url-translation-files). Do not delete these files if they contain translated URLs.
- **Remove** `data-rosey-tagger` attributes from your HTML templates (or replace with your own script, if needed)
- **Remove** `generateRoseyId` **imports** — replace with static key strings (or replace with your own helper function, if needed)
- **Remove the `declare module 'rosey-cloudcannon-connector/utils'`** line from your TypeScript declarations (e.g. `env.d.ts`)

### 6. Replace content-derived keys with static keys

v2 has no `generateRoseyId()`. Use a descriptive key instead, so a changed heading is flagged as [stale](/docs/stale-translations/) and keeps its translation:

**v1 (Astro example):**

```astro
---
import { generateRoseyId } from "rosey-cloudcannon-connector/utils";
---
<h1 data-rosey={generateRoseyId(heading.text)}>{heading.text}</h1>
```

**v2:**

```astro
<h1 data-rosey="hero-title">{heading.text}</h1>
```

To keep using the text as the key, slugify it yourself. This suits short text, such as nav links and tags. See [Choosing good keys](/docs/tagging-content/#choosing-good-keys).

v2 has no auto-tagger either. For rendered markdown, put one `data-rosey` on the element around it:

```astro
<div class="markdown-text" data-rosey="markdown" set:html={markdownContent} />
```

For long content, such as blog posts, use [split-by-directory](/docs/split-by-directory/) instead.

#### Locale picker links

If your site has a visitor-facing locale picker, add `data-rosey-ignore` to the picker's `<a>` tags. Rosey rewrites internal links to add locale prefixes — without `data-rosey-ignore`, the "switch to English" link on a French page would be rewritten to point to the French version.

### 7. Remap existing translations

Your existing translations are saved under the old keys, so copy them to the new ones. **Do this before running `npm run build` or pushing**, because a normal build removes keys that are no longer on the site.

1. Copy [`remap-locale-keys.mjs`](https://github.com/CloudCannon/rcc/blob/main/scripts/remap-locale-keys.mjs) into your site's `scripts` folder. It matches old and new keys by their source text.
2. Build your site with your SSG's own command, such as `npx eleventy`.
3. Add the new keys, keeping the old ones, then copy the translations across:

```bash
npx rosey generate --source dist
npx rosey-cloudcannon-connector write-locales --keep-unused --rosey-dir rosey --build-dir dist
node scripts/remap-locale-keys.mjs
```

Add `--dry-run` to the last command to preview it. Check the locale files, then run `npm run build`, which removes the old keys.

### 8. Verify

After completing the migration:

1. Push your changes and trigger a CloudCannon build
2. Open a page in the Visual Editor
3. Confirm the locale switcher FAB appears
4. Switch to a locale and verify translations load
5. Make an edit and confirm it saves

If the switcher doesn't appear, check the [troubleshooting guide](/docs/troubleshooting/).
