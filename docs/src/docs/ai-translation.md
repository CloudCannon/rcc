---
_schema: docs
permalink: /docs/ai-translation/
title: "AI-Powered Translation"
layout: layouts/page.html
eleventyNavigation:
  key: "AI-Powered Translation"
  order: 1
tags: "workflows"
SEO_options:
  title:
  image:
  description:
draft: false
---
Rosey locale files are designed to be AI-friendly. Their flat JSON structure, predictable entries, and namespace-rich keys make them an ideal target for automated translation — whether through an AI coding agent, a custom script, or a manual LLM workflow.

## Why Locale Files Work Well with AI

Traditional translation workflows have a cold-start problem: every build cycle, a translator (human or machine) faces the entire site's text and must figure out what's new, what's changed, and what's already done. Rosey locale files solve this structurally:

### Incremental by design

When `write-locales` creates a new entry, it sets `value` to the English original. Untranslated entries are instantly detectable by comparing `value` to `original` — no diffing, no external state, no tracking database. An AI agent translates only what's new and leaves everything else untouched.

### Stale detection built in

Each entry carries these fields:

```json
{
  "hero:title": {
    "original": "Welcome to Sendit",
    "value": "Bienvenue chez Sendit",
    "_base_original": "Welcome to Sendit"
  }
}
```

| Field | Updated by | Purpose |
|-------|-----------|---------|
| `original` | Editor or AI (on translate/review) | Source text when the translation was last acknowledged |
| `value` | Editor or AI | The translation |
| `_base_original` | `write-locales` (each build) | Current source text from `base.json` |

When the source text changes, `_base_original` updates but `original` stays the same. The mismatch (`original !== _base_original`) flags the entry as stale. An AI agent can target only stale entries for re-translation, using the old `original` and `value` as context for what changed. The two fields are kept on one HTML serialization ([Serialization](/docs/stale-translations/#serialization)), so a mismatch means the words changed, not the markup style — no tokens spent re-translating a reformat.

### Context-rich keys

Rosey keys encode page and section information: `nav:about`, `index:hero:title`, `blog:recent-posts`. This namespace context helps AI disambiguate short strings ("More", "Back", "Home") without requiring a screenshot or page visit.

## Workflows

### 1. AI coding agent (recommended)

Agent skills guide an AI coding assistant through the translation process. Add them to your project:

```bash
npx skills add CloudCannon/agent-skills --all
```

The `translate-site` skill walks the agent through reading the locale file, classifying entries, translating in context-aware batches, and writing back valid JSON — and covers split-by-directory content collections in the same skill.

With the skill installed, tell your AI assistant:

> "Translate `rosey/locales/fr.json` into French"

The agent reads the skill, follows the procedure, and translates only what's needed.

### 2. Custom script

To translate with your own script, such as one calling a translation API, let [`prepare-translations` and `merge-translations`](/docs/translation-commands/) handle the locale file. Your script only fills in the values between them:

```javascript
// scripts/translate.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const locale = "fr";
const taskFile = `rosey/.rcc/translation-task-${locale}.json`;
const rcc = (command) =>
  execFileSync("npx", ["rosey-cloudcannon-connector", command, "--locale", locale], {
    stdio: "inherit",
  });

// 1. Collect the entries that need translating
rcc("prepare-translations");

// With nothing to translate, there's no task file
if (existsSync(taskFile)) {
  const task = JSON.parse(readFileSync(taskFile, "utf-8"));

  // 2. Translate them with your preferred API or LLM
  for (const entry of Object.values(task.untranslated)) {
    entry.value = await yourTranslationAPI(entry.original, "en", locale);
  }
  for (const entry of Object.values(task.stale)) {
    entry.value = await yourTranslationAPI(entry.new_original, "en", locale);
  }
  writeFileSync(taskFile, JSON.stringify(task, null, 2));

  // 3. Put the translations in the locale file
  rcc("merge-translations");
}
```

This covers new text, text whose source has changed, and text that stays the same in every language. The `reused` entries already have a value, so the script leaves them alone.

Run it after `write-locales`, in your build script, a CI step or by hand. For machine translation APIs, TMS platforms and CI automation patterns, see [External Integrations](/docs/integrations/).

### 3. Manual LLM workflow

For quick one-off translations, paste the locale file contents into any LLM with instructions like:

> "Translate all entries where `value` equals `original` into French. Preserve HTML tags. Keep keys sorted. Return valid JSON."

Then paste the result back into the file. This is less repeatable than the agent or script approaches but works in a pinch.

## The Efficiency Argument

Without this structure, AI translation of a website involves:

1. Crawling every page to find translatable text
2. Diffing against previous translations to find what's new
3. Managing state across runs to avoid re-translating
4. Figuring out where to write translations back

With Rosey locale files, all of that collapses to: read a JSON file, find entries where `value === original`, translate them, write the file. The data format *is* the state management.

This means:
- **No wasted tokens** re-translating already-translated content
- **Reviewable diffs** — `git diff` shows exactly what changed
- **Idempotent runs** — translating twice produces the same output
- **No external state** — the locale file is the single source of truth

## Agent Skills

Agent skills for AI coding assistants are maintained in [CloudCannon/agent-skills](https://github.com/CloudCannon/agent-skills), not shipped with this package. These are structured markdown files that guide agents through common workflows:

| Skill | Purpose |
|-------|---------|
| `make-site-multilingual` | Get a site Rosey-ready (with the RCC as an optional visual-editing layer); also covers migrating from an existing i18n system and upgrading from RCC v1 to v2 |
| `translate-site` | Translate Rosey locale files (untranslated + stale entries) and split-by-directory content collections with AI |

Install them with:

```bash
npx skills add CloudCannon/agent-skills --all
```

The files are plain markdown and work with any AI tool that reads instructions from files.
