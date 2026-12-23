---
_schema: docs
permalink: /docs/init/
title: "init CLI"
layout: layouts/page.html
eleventyNavigation:
  key: "init CLI"
  order: 1
tags: "reference"
SEO_options:
  title:
  image:
  description:
draft: false
---
The setup wizard. It inspects your project, installs `rosey` and `rosey-cloudcannon-connector`, adds the Rosey steps to your `build` script, and adds the required entries to your CloudCannon config.

```bash
npx rosey-cloudcannon-connector init [options]
```

It runs interactively by default. Pass `--yes` to run headless, for CI and agent automation.

`init` handles the machine-editable parts of setup. It does **not** tag your templates or add the client import to your layout — those are yours to do afterwards, and it prints instructions for both when it finishes. See [Getting Started](/docs/) for the whole picture.

## Options

| Flag | Description |
| --- | --- |
| `-y, --yes` | Skip all prompts and use flags plus defaults |
| `-l, --locales <codes>` | Comma-separated locale codes, e.g. `fr,de,es`. Required in `--yes` mode unless your Rosey config sets `languages` |
| `--default-language <code>` | Default/source language (default: `en`) |
| `-b, --build-dir <dir>` | Build output directory (default: auto-detected, else `dist`) |
| `--rosey-dir <dir>` | Rosey source directory (default: `rosey`) |
| `--content-at-root` | Serve the default language at root URLs (default) |
| `--no-content-at-root` | Serve the default language under a locale prefix, with a redirect at the root |
| `-h, --help` | Show help |

Locale codes are trimmed and lowercased, so `--locales "FR, de"` becomes `fr,de`. A locale that already has a file keeps that file's name, such as `pt-BR.json`.

### Where defaults come from

For each value, the first source that supplies one wins:

| Value | Precedence |
| --- | --- |
| Locales | `--locales` → `languages` in your Rosey config |
| Default language | `--default-language` → `default_language` in your Rosey config → `en` |
| Build directory | `--build-dir` → `source` in your Rosey config → first of `dist`, `_site`, `build`, `out` that exists → `dist` |
| Rosey directory | `--rosey-dir` → the parent of the `locales` directory in your Rosey config → `rosey` |

Because the Rosey config feeds these, running `init` on a site that already has one usually needs no flags at all. In interactive mode these appear as pre-filled prompt answers, so you can see and override each one.

## Examples

Interactive, answering the prompts yourself:

```bash
npx rosey-cloudcannon-connector init
```

Headless with two locales:

```bash
npx rosey-cloudcannon-connector init --yes --locales fr,de
```

Headless, overriding everything:

```bash
npx rosey-cloudcannon-connector init --yes \
  --locales fr,de,es \
  --default-language en \
  --build-dir dist \
  --rosey-dir rosey \
  --no-content-at-root
```

## What it detects

Before asking anything, `init` reports what it found:

- **Rosey config** — `source`, `languages` and `default_language`, read from the environment or your `rosey.{yml,yaml,json}` file
- **CloudCannon config** — the first of the recognised config filenames, and whether it declares a `source` key
- **Build directory** — the first of `dist`, `_site`, `build`, `out` that exists on disk
- **Package manager** — from the lockfile: `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`/`bun.lockb`, or `package-lock.json`, defaulting to npm
- **Installed dependencies** — whether `rosey` and `rosey-cloudcannon-connector` are already in `dependencies` or `devDependencies`
- **Bookshop** — a `bookshop.config.cjs`, `_bookshop/`, or `component-library/bookshop/`
- **Bundled framework** — `astro`, `next`, `nuxt`, `@sveltejs/kit` or `gatsby` in your dependencies

That last one changes the output: on a bundled framework the client resolves as a bare specifier, so `init` leaves `install-client` out of the scripts and tells you to import the package name. Everywhere else it includes the step and tells you to import `/_rcc/client.mjs`. Detection deliberately matches only these frameworks, not bundlers like Vite or esbuild on their own — an Eleventy site can bundle a separate asset entry while its templates stay unbundled, and reading that as "bundled" would silently drop the `install-client` step from a site that needs it. See [SSG Setup](/docs/ssg-setup/).

## What it changes

### 1. Installs dependencies

Installs whichever of `rosey` and `rosey-cloudcannon-connector` are missing, using the detected package manager. With no `package.json` it skips this and prints the command to run yourself.

### 2. Adds Rosey to your build script

`init` adds a set of `rosey` scripts to `package.json` and puts `&& npm run rosey` on the end of `build`, using your package manager. In interactive mode you see the scripts first and confirm before they're written.

A default run on an Eleventy site produces:

```json
{
  "scripts": {
    "build": "eleventy && npm run rosey",
    "rosey": "npm run rosey:generate && npm run rosey:locales && npm run rosey:client && npm run rosey:build",
    "rosey:generate": "rosey generate --source dist",
    "rosey:locales": "rosey-cloudcannon-connector write-locales --rosey-dir rosey --build-dir dist --locales fr,de",
    "rosey:client": "rosey-cloudcannon-connector install-client --build-dir dist",
    "rosey:build": "rm -rf _untranslated_site && mv dist _untranslated_site && rosey build --source _untranslated_site --dest dist --default-language en --default-language-at-root --exclusions \"\\.(html?)$\""
  }
}
```

`--no-content-at-root` drops the `--default-language-at-root` flag from `rosey:build`. A detected bundled framework drops the `rosey:client` script.

`init` doesn't guess in these cases. It prints what to do instead:

- **No `build` script** (a Nuxt site that uses `generate`, say): the `rosey` scripts are added, and you chain `npm run rosey` onto the script that builds your site
- **No `package.json`**: the scripts are printed for you to add
- **`.cloudcannon/postbuild` already runs Rosey**: `package.json` is left alone, because running both would translate the site twice. See [Moving from a postbuild hook](#moving-from-a-postbuild-hook)

If your SSG doesn't empty its output folder, as Eleventy and Hugo don't, add that to the start of `build` (`rm -rf dist && eleventy && npm run rosey`). Otherwise Rosey keeps the translated pages from your last local build.

Steps that read the finished site, such as Pagefind, have to run after Rosey or they only see the default language. `init` adds Rosey to the end of `build`, so move those steps after it.

To use your own script with `write-locales`, or instead of it, edit the scripts afterwards. See [External Integrations](/docs/integrations/) and [Using your own script](/docs/write-locales/#using-your-own-script-instead-of-write-locales).

### 3. Removes a `source` key from your CloudCannon config

A CloudCannon config with `source:` pointing at a subdirectory breaks locale editing, because the locale files live at the repo root and can't be reached from inside the source directory. `init` removes the key and prepends the old source path to every affected path — under `paths`, `collections_config`, `data_config` and `file_config` — so the rest of your config keeps resolving. Schema paths are skipped, since CloudCannon doesn't apply `source` to them.

In interactive mode you're asked first, and declining leaves a warning. **In `--yes` mode this rewrite happens without a prompt.** Config formats it can't rewrite (`.cjs`) get printed instructions instead.

A `source` of `.` or `/` is treated as no source at all and left alone.

### 4. Updates the CloudCannon config

Adds a `data_config` entry per locale:

```yaml
data_config:
  locales_fr:
    path: rosey/locales/fr.json
  locales_de:
    path: rosey/locales/de.json
```

To make the locale files browsable in the sidebar as well, see [Editing locale files as a collection](/docs/configuration/#editing-locale-files-as-a-collection).

Existing `locales_*` entries are left as they are, so you can re-run `init` to add a locale. With no CloudCannon config present, one is created. A `.cjs` config can't be modified programmatically, so the entries are printed for you to paste.

### 5. Prints next steps

The parts `init` can't do for you:

1. Check the build command in your CloudCannon site settings is `npm run build`
2. Set `CLOUDCANNON_SYNC_PATHS=/rosey/` in your CloudCannon site settings, so `base.json` and the locale files generated during the build are synced back to your repo
3. Make sure your root `<html>` tag carries the right `lang` attribute
4. Tag translatable elements with `data-rosey` — see [Tagging Content](/docs/tagging-content/)
5. Import the client in your layout, in the form matching your SSG — see [SSG Setup](/docs/ssg-setup/)

## Re-running init

`init` is safe to run again. Dependency installation skips what's present, config edits skip entries that already exist, and Rosey is only added to `build` once.

Existing `rosey` scripts are never overwritten. If your options change one, such as a new code in `--locales`, `init` prints the new version for you to paste.

## Moving from a postbuild hook

A `.cloudcannon/postbuild` file that runs Rosey still works, but only CloudCannon runs it, so local builds aren't translated. To move:

1. Delete the Rosey commands from `.cloudcannon/postbuild`, and the file itself if nothing is left
2. Run `init` again, or add [the scripts](#2-adds-rosey-to-your-build-script) by hand
3. Check the build command in your CloudCannon site settings is `npm run build`

Leave `npx @bookshop/generate` in the hook. It needs a file CloudCannon writes after the build command.
