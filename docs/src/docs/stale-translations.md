---
_schema: docs
permalink: /docs/stale-translations/
title: "Stale Translation Detection"
layout: layouts/page.html
eleventyNavigation:
  key: "Stale Translation Detection"
  order: 4
tags: "guides"
SEO_options:
  title:
  image:
  description:
draft: false
---
When source text changes after a translation was last reviewed, the connector highlights out-of-date translations in the Visual Editor. This helps editors keep translations in sync with evolving content without losing track of what needs attention.

## How it works

Each locale entry stores three fields:

| Field | Role |
| --- | --- |
| `original` | The source text when the translation was last acknowledged or edited |
| `value` | The translated text |
| `_base_original` | The current source text from `base.json`, updated by `write-locales` on every build |

A translation is **stale** when its source text has changed since it was last reviewed. The connector checks in two ways:

- **Build:** `_base_original` differs from `original`. This shows whenever the page is opened.
- **Live:** the text on the page differs from `original`. This catches a change made in the current session, before a build. It compares visible text only, so a formatting change, such as bolding a word, is flagged after the next build.

Entries with no `_base_original` are never flagged (see [Opting out](#opting-out)).

### Example

A translator reviewed the title when it said "Welcome to Sendit" and entered a French translation:

```json
{
  "hero:title": {
    "original": "Welcome to Sendit",
    "value": "Bienvenue chez Sendit",
    "_base_original": "Welcome to Sendit"
  }
}
```

Later, an editor changes the English title to "Welcome to Sendit — Email Made Easy". The next build updates `_base_original` but leaves `original` untouched:

```json
{
  "hero:title": {
    "original": "Welcome to Sendit",
    "value": "Bienvenue chez Sendit",
    "_base_original": "Welcome to Sendit — Email Made Easy"
  }
}
```

Now `original !== _base_original`, so the connector flags this translation as stale.

## Visual indicators

When viewing a locale in the Visual Editor, stale translations show:

- **Grey and yellow dashed outline** around the translatable element — grey for "out of date", yellow to keep CloudCannon's editable cue. There is no background fill, so it stays legible over any page design.
- **Grey count badge** on the bottom-left corner of the locale FAB, showing the total number of stale translations for the current locale
- **Stale items panel** — each locale button in the popover has a toggle that opens a list of all stale translations. Each item lets you:
  - **Click the text** to scroll to that element on the page and drop the cursor into its editor.
  - **Expand the chevron** to see *what changed* in the source — an inline word-level diff of the old vs current English, with added words highlighted and removed words struck through.
  - **Click the checkmark** to mark that item as reviewed.

  A **"Mark all as reviewed"** button at the bottom clears every item at once.

## Resolving stale translations

- **Edit the translation.** Any edit marks it as reviewed.
- **Mark as reviewed.** Click the checkmark beside it in the stale panel. Use this when the translation is still right, such as after a typo fix in the source.
- **Mark all as reviewed.** The button at the bottom of the panel clears every stale translation in that locale.

Each of these sets `original` to the current source text, so the translation isn't flagged again until the source changes.

## Serialization

Rosey and CloudCannon's editor write the same HTML slightly differently, such as the whitespace between blocks, or `<br/>` and `<br>`. These differences don't make a translation stale. When `original` differs from the source only in this way, `write-locales` rewrites it to match `_base_original`, and the build log counts it as `healed`. The translation isn't changed.

## Opting out

Stale detection requires the `_base_original` field. If you're using your own script instead of `write-locales` and don't include `_base_original` on an entry, stale detection is skipped for that entry — no indicators will appear.

See [write-locales: Using your own script](/docs/write-locales/#using-your-own-script-instead-of-write-locales) for details on the expected locale file format.
