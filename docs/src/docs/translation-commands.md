---
_schema: docs
permalink: /docs/translation-commands/
title: "prepare-translations & merge-translations CLI"
layout: layouts/page.html
eleventyNavigation:
  key: "prepare-translations & merge-translations CLI"
  order: 3
tags: "reference"
SEO_options:
  title:
  image:
  description:
draft: false
---
`prepare-translations` collects the entries of a locale file that need translating into a small task file. `merge-translations` puts the finished translations back into the locale file.

Neither command translates anything. Between the two, something else fills in the values: usually an AI agent, but a script or a person can do it too. The commands mainly exist to help agents, by handing over only the text that needs work, in a fixed format.

```bash
npx rosey-cloudcannon-connector prepare-translations --locale fr
# fill in each "value" in rosey/.rcc/translation-task-fr.json
npx rosey-cloudcannon-connector merge-translations --locale fr
```

Run them after a build, so the locale file matches the site's current text.

## prepare-translations

| Flag | Description |
| --- | --- |
| `-l, --locale <code>` | **(required)** Locale to prepare |
| `--rosey-dir <dir>` | Directory with `base.json` and `locales/` (default: `base` and `locales` in your Rosey config, else `rosey`) |
| `-o, --output <path>` | Task file (default: `{rosey-dir}/.rcc/translation-task-{code}.json`) |
| `-e, --examples <n>` | How many existing translations to include as tone examples (default: 5) |
| `-f, --force` | Replace a task file that has unmerged translations |
| `-h, --help` | Show help |

- **Reads** `{rosey-dir}/locales/{code}.json`, and `{rosey-dir}/base.json` to say which pages some text is on.
- **Writes** the task file, replacing any earlier one for that locale. If the earlier one has translations that still need merging, it stops with an error unless you pass `--force`. With nothing to translate, it writes no file.
- **Never changes** the locale file.

It also prints any untranslated text that has [its own translation field](/docs/write-locales/#text-with-its-own-translation-field). That text is left out of the task file, because its translation belongs in the field.

## The task file

```json
{
  "_meta": {
    "locale": "fr",
    "source_file": "rosey/locales/fr.json",
    "tone_examples": [
      { "key": "nav:signup", "original": "Sign up today", "value": "Inscrivez-vous dès aujourd'hui" }
    ]
  },
  "untranslated": {
    "hero:title": { "original": "Welcome to Sendit" }
  },
  "stale": {
    "hero:subtitle": {
      "old_original": "The best email platform",
      "new_original": "The fastest email platform",
      "old_value": "La meilleure plateforme email"
    }
  },
  "reused": {
    "footer:signup": { "original": "Sign up", "value": "S'inscrire" }
  }
}
```

| Section | What it holds | What to do |
| --- | --- | --- |
| `untranslated` | Text with no translation yet | Add a `value` translating `original` |
| `stale` | Text whose source changed after it was translated | Add a `value` translating `new_original`. The old text and translation are there for context |
| `reused` | Untranslated text that is already translated under another key | `value` is filled in with that translation. Correct any that don't fit where they're used |

`_meta.tone_examples` holds existing translations to match for tone and wording.

To leave an entry for later, leave out its `value`. It's offered again next time.

## merge-translations

| Flag | Description |
| --- | --- |
| `-l, --locale <code>` | **(required)** Locale to merge |
| `--rosey-dir <dir>` | Directory with `base.json` and `locales/` (default: `base` and `locales` in your Rosey config, else `rosey`) |
| `-i, --input <path>` | Task file (default: `{rosey-dir}/.rcc/translation-task-{code}.json`). Pass it if you used `--output` |
| `--dry-run` | Print the result without changing any file |
| `-h, --help` | Show help |

- **Reads** the task file and the locale file.
- **Writes** each filled-in `value` to the locale file, and marks the entry as reviewed against the text it was translated from. If the source changed again in the meantime, the entry stays [out of date](/docs/stale-translations/).
- **Deletes** the task file once something has been merged.

Entries that have since left the locale file, or gained their own translation field, aren't merged. The command lists them.

### HTML warnings

Translations should keep the HTML of the original. The command compares the opening tags, closing tags, `href`s and `src`s of each pair, in any order, and prints the ones that differ:

```
RCC: 1 with HTML that differs from the original. They are merged, and need no action if the difference is intentional:

  hero:intro
    </strong>: 1 in the original, 0 in the translation
    original:    <p>Built for <strong>teams</strong></p>
    translation: <p>Conçu pour les <strong>équipes</p>
```

Everything is merged either way. Ignore a warning when the difference is deliberate, such as a link to a French version of a page. Fix a real mistake, such as a missing closing tag, in the locale file or the Visual Editor.

## Text that stays the same

Some text is the same in every language, such as a brand name. Set its `value` to the original. `merge-translations` then adds `_kept_original` to the entry and lists it, so text copied by mistake stands out:

```json
{
  "footer:brand": {
    "original": "Sendit",
    "value": "Sendit",
    "_base_original": "Sendit",
    "_kept_original": true
  }
}
```

`prepare-translations` leaves the entry out from then on, until its source text changes. To have it offered again sooner, delete `_kept_original` from the entry.
