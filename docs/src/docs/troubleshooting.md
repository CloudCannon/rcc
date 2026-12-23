---
_schema: docs
permalink: /docs/troubleshooting/
title: "Troubleshooting"
layout: layouts/page.html
eleventyNavigation:
  key: "Troubleshooting"
  order: 4
tags: "reference"
SEO_options:
  title:
  image:
  description:
draft: false
---
## The locale switcher doesn't appear

- Confirm you're in the CloudCannon Visual Editor (not the Content Editor or a local dev server)
- Check that the script is being imported — look for `RCC:` messages in the browser console
- Ensure `write-locales --build-dir` ran successfully in your build and `/_rcc/locales.json` is being served
- If `_rcc/locales.json` is in `_untranslated_site` but not in the translated site, add `--exclusions "\.(html?)$"` to `rosey build`. Rosey leaves out JSON files by default. See [Getting Started: Step 4](/docs/#step-4-add-rosey-to-your-build)
- Ensure at least one `data-rosey` element exists inside the snapshot boundary
- Check that a `<main>` element or `[data-rcc]` element exists on the page

**Nothing in the console at all** means the client never loaded. On a non-bundled SSG that's usually one of two things: the layout is importing the bare specifier `rosey-cloudcannon-connector` (which no browser can resolve — you'd see `Failed to resolve module specifier`), or `install-client` didn't run so `/_rcc/client.mjs` 404s. See [SSG Setup](/docs/ssg-setup/).

**`RCC: loaded` but no switcher** means the client loaded but stopped early. Look for a warning starting with `RCC:` in the console. It says whether the boundary, the locale manifest or the `data-rosey` elements are missing. There's no warning when `data-rcc-exclude` hides every locale on the page.

## Translations aren't loading

- Check that `data_config` entries exist in `cloudcannon.config.yml` with the correct `locales_{code}` naming
- Verify the locale JSON files exist at the paths specified in `data_config`
- Look for `RCC:` warnings in the browser console
- Enable verbose logging with `data-rcc-verbose` for detailed output

## Edits aren't saving

- CloudCannon's data API handles persistence — ensure you see the "Unsaved changes" indicator in the CloudCannon toolbar after editing
- Check that the `data_config` path matches the actual file location in your repo

## Stale badges show unexpected counts

- Run `write-locales` to update `_base_original` fields — this happens automatically in the build
- If you've edited source content locally, push and trigger a CloudCannon build to regenerate `base.json` and update `_base_original` values

## Inline editors don't match expected toolbar options

- The connector pre-scans `_inputs` config from the original container at init time. If your `_inputs` rules don't apply to elements inside the snapshot boundary, the connector won't pick them up.
- Remember that `type` is always forced to `"html"` — only toolbar options (bold, italic, link, styles, snippets, etc.) are inherited from your config. Because they ride on `options`, forcing the `type` doesn't drop any controls.
- The connector passes the original element's raw `data-type` as the editor's `elementType`, mirroring CloudCannon's native editor. This matters for the toolbar: an inline `styles` dropdown (accented-text styles) only renders on a `text`/`block` editor, not a bare `span`. If a heading shows its styles menu in the Original view but an empty toolbar in a locale view, check the element carries `data-type` (Astro helpers like `Heading.astro` emit `data-type="text"`).
- For how the editor type is chosen when an element has no `data-type`, see [Element type detection](/docs/configuration/#element-type-detection).
