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
There are three ways to translate locale files with AI: a coding agent, your own script, or pasting text into an LLM. Each entry in a [locale file](/docs/write-locales/) shows whether it's translated, untranslated or [stale](/docs/stale-translations/), so you only translate what's new or changed.

## Workflows

### 1. AI coding agent (recommended)

Add the [CloudCannon agent skills](https://github.com/CloudCannon/agent-skills) to your project:

```bash
npx skills add CloudCannon/agent-skills --all
```

Then ask your agent to translate a file, for example: "Translate `rosey/locales/fr.json` into French". The `translate-site` skill translates new and stale entries, and covers [split-by-directory](/docs/split-by-directory/) content too.

To set up a site for translation, use the `make-site-multilingual` skill. It also covers moving from another i18n system or from RCC v1.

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

For a one-off translation, run [`prepare-translations`](/docs/translation-commands/) and paste the task file into any LLM with instructions like:

> "Add a French `value` to each entry in `untranslated` and `stale`. Translate `original`, or `new_original` for stale entries. Keep the HTML tags. Return the whole file as valid JSON."

Save the result over the task file, then run `merge-translations`.
