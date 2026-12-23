---
_schema: docs
permalink: /docs/integrations/
title: "External Integrations"
layout: layouts/page.html
eleventyNavigation:
  key: "External Integrations"
  order: 2
tags: "workflows"
SEO_options:
  title:
  image:
  description:
draft: false
---
The connector's locale files are flat JSON with a stable, predictable structure. This makes them a natural integration point for external translation services, custom middleware, and CI automation. This guide covers patterns for plugging into the pipeline.

## The integration model

Every tool in the stack — `write-locales`, Rosey, your custom scripts, external APIs — reads and writes the same set of locale JSON files in `rosey/locales/`. There's one file per locale, one format, and one place to look:

```json
{
  "hero:title": {
    "original": "Welcome to Sendit",
    "value": "Bienvenue chez Sendit",
    "_base_original": "Welcome to Sendit"
  }
}
```

The three fields give any tool enough context to act:

- **`value === original`** → untranslated (needs translation)
- **`original !== _base_original`** → stale (source text changed since last translation)
- **`value !== original` and `original === _base_original`** → translated and up to date (leave it alone)

Any script that can read JSON, make decisions based on these three fields, and write JSON back is a valid integration.

Two optional fields mark entries a translation script should skip:

- **`_from_field`** → the translation comes from [its own content field](/docs/write-locales/#text-with-its-own-translation-field), and the next build overwrites any change made here
- **`_kept_original`** → [deliberately the same as the original](/docs/translation-commands/#text-that-stays-the-same), so skip it while `value === original` and it isn't stale

[`prepare-translations` and `merge-translations`](/docs/translation-commands/) apply all of these rules for you.

A plain `!==` is enough for the stale check: `write-locales` converges `original` and `_base_original` on one serialization, so the comparison doesn't trip on whitespace or markup style. See [Serialization](/docs/stale-translations/#serialization).

### Pipeline overview

The standard build runs three Rosey steps after your site build:

```
rosey generate  →  write-locales  →  rosey build
     ↓                  ↓                 ↓
  base.json      locale JSON files    translated site
```

Your middleware slots in around `write-locales` — before it, after it, or in place of it. Everything downstream (Rosey's build step, the connector's Visual Editor runtime) just reads the locale JSON files and doesn't care how they got there.

## Pipeline insertion points

### After `write-locales` (most common)

Let `write-locales` handle key syncing (adding new entries, removing stale ones, updating `_base_original`), then run your script on the resulting locale files. This is the simplest pattern — you get clean, up-to-date files and only need to fill in translations.

Add your script to the `rosey` chain in `package.json`, after `rosey:locales`:

```json
"rosey": "npm run rosey:generate && npm run rosey:locales && npm run rosey:translate && npm run rosey:client && npm run rosey:build",
"rosey:translate": "node scripts/translate.mjs"
```

The other scripts are in [Getting Started: Step 4](/docs/#step-4-add-rosey-to-your-build).

### Before `write-locales`

Pull translations from an external source into the locale files first, then let `write-locales` run. On entries it finds, `write-locales` leaves `value` alone and updates `_base_original` — so externally-provided translations survive the sync. The exception is text with [its own translation field](/docs/write-locales/#text-with-its-own-translation-field), where a filled-in field always wins. It may rewrite `original` when the source says the same thing in a different serialization (see [Serialization](/docs/stale-translations/#serialization)), which changes the spelling of the anchor, never its content.

```json
"rosey": "npm run rosey:generate && npm run rosey:pull && npm run rosey:locales && npm run rosey:client && npm run rosey:build",
"rosey:pull": "node scripts/pull-from-tms.mjs"
```

### Replace `write-locales` entirely

If your workflow doesn't need `write-locales` at all, replace it with your own script. See [write-locales: Using your own script](/docs/write-locales/#using-your-own-script-instead-of-write-locales) for what the connector expects.

Keep the `rosey:client` script (`install-client`) in your build regardless. It's a separate command that copies the browser client into your build output, independent of how locale files get generated — see [SSG Setup](/docs/ssg-setup/).

## Machine translation example

To fill in translations from an API such as DeepL or Google Translate, use the script in [AI-Powered Translation: Custom script](/docs/ai-translation/#2-custom-script). It collects the text that needs translating, calls your API and puts the results in the locale file. With nothing to translate, it makes no API calls. The example handles one locale, so loop over your locale codes if you have more.

## External TMS integration (Crowdin, Phrase, Smartling, etc.)

Pull finished translations before `write-locales`, and push new text after it:

```json
"rosey": "npm run rosey:generate && npm run rosey:pull && npm run rosey:locales && npm run rosey:push && npm run rosey:client && npm run rosey:build"
```

- **Push:** send the TMS each entry that is untranslated or stale.
- **Pull:** write each finished translation to `value`, and set `original` to the source text it was translated from. Otherwise a stale entry stays marked as stale.

The locale files in git stay the source of truth. The TMS only fills in values.

## Validation and QA middleware

`merge-translations` [warns about translations whose HTML differs](/docs/translation-commands/#html-warnings) from the original. To stop the build on a problem, add your own check to the `rosey` chain after the translation step. A non-zero exit code fails the build. Compare `value` with `original`, not `_base_original`, which may be newer than the translation.

## Scheduling translation with CI

Every commit starts a CloudCannon build, and your translation script runs in each one. A schedule helps when translations arrive without a commit, such as from a TMS. This GitHub Actions workflow starts a build each night:

{% raw %}
```yaml
# .github/workflows/translate.yml
name: Scheduled translation build

on:
  schedule:
    - cron: "0 3 * * *" # Nightly at 3am UTC
  workflow_dispatch: # Manual trigger

jobs:
  trigger-build:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger CloudCannon build
        run: |
          curl -X POST "https://app.cloudcannon.com/api/v0/sites/${{ secrets.CC_SITE_ID }}/builds" \
            -H "X-API-KEY: ${{ secrets.CC_API_KEY }}"
```
{% endraw %}

### Gating translation with environment variables

To translate on only some sites, such as production but not staging, check an environment variable:

```json
"rosey:translate": "if [ \"$RUN_TRANSLATION\" = \"true\" ]; then node scripts/translate.mjs; fi"
```

Set `RUN_TRANSLATION=true` in the settings of the CloudCannon site that should translate. A variable set in the GitHub workflow doesn't reach the CloudCannon build.

## Further reading

- [write-locales CLI](/docs/write-locales/) — full reference for `write-locales`, including the [contract for custom scripts](/docs/write-locales/#using-your-own-script-instead-of-write-locales)
- [AI-Powered Translation](/docs/ai-translation/) — using AI coding agents and LLMs for translation
- [Incremental Translation](/docs/incremental-translation/) — strategies for rolling out translations progressively
- [Stale Translation Detection](/docs/stale-translations/) — how the `_base_original` field powers stale detection
