---
_schema: docs
permalink: /docs/
title: "Getting Started"
layout: layouts/page.html
eleventyNavigation:
  key: "Getting Started"
  order: 1
tags: "page"
SEO_options:
  title:
  image:
  description:
draft: false
---
This guide walks you through going from zero to a working translation editing setup. There are four things to configure:

1. Mark up your HTML with `data-rosey` attributes
2. Import the client-side script in your layout
3. Configure `cloudcannon.config.yml` with `data_config` entries for each locale
4. Add `write-locales`, `install-client` and `rosey build` to your build script

## Quick Start (non-interactive)

If you're automating setup (CI, scripting, or agent-driven), you can skip all prompts with `--yes`:

```bash
npx rosey-cloudcannon-connector init --yes --locales fr,de
```

This uses sensible defaults for everything not specified. You can override any default:

```bash
npx rosey-cloudcannon-connector init --yes \
  --locales fr,de,es \
  --default-language en \
  --build-dir dist \
  --rosey-dir rosey \
  --content-at-root
```

Run `npx rosey-cloudcannon-connector init --help` for the full list of flags, or see the [init CLI reference](/docs/init/) for what each one does, what the wizard detects, and everything it writes.

After running `init`, you still need to tag your templates with `data-rosey` attributes (Step 1 below) and import the client-side script (Step 2 below).

## Step 1: Add `data-rosey` to translatable elements

Any element with a `data-rosey` attribute is automatically picked up by both Rosey and this connector. The attribute value is the translation key:

```html
<h1 data-rosey="hero:title">Welcome to my site</h1>
<p data-rosey="hero:subtitle">The best site on the internet</p>
```

`data-rosey` is all that's needed — the connector creates its own inline editors and does not require editable regions or Bookshop. If your site already uses CloudCannon's editable regions, the two work together:

```html
<editable-text data-editable="text" data-prop="title" data-rosey="hero:title">
  Welcome to my site
</editable-text>
```

See [Tagging Content](/docs/tagging-content/) for full details on namespacing and key resolution.

## Step 2: Import the script in your layout

Import the client in your site's layout file. It self-initializes when the CloudCannon Visual Editor fires the `cloudcannon:load` event — it does nothing outside the editor, so there's no performance cost in production.

The `install-client` command in your build script (Step 4) copies the client into your build output at `_rcc/client.mjs`, so you import it by URL. This works on every static site generator:

```html
<script>
  if (window?.inEditorMode) {
    import("/_rcc/client.mjs").catch(console.error);
  }
</script>
```

The `window.inEditorMode` flag is set by CloudCannon's Visual Editor before your scripts run. Keep the `.catch` — without it a missing file is an unhandled rejection that's easy to miss, and "the client didn't load" otherwise looks identical to "the editor isn't working".

**If your site is bundled** (Astro or another Vite-based framework), you can instead import the bare specifier and let the bundler resolve it, which gets you its hashing and versioning:

```astro
<script>
  if (window?.inEditorMode) {
    import("rosey-cloudcannon-connector");
  }
</script>
```

Only bundled sites can do this — a browser has no `node_modules` lookup, so on 11ty, Hugo, Jekyll and friends a bare specifier throws `Failed to resolve module specifier` and the client never loads. That's what `install-client` exists for.

See [SSG Setup](/docs/ssg-setup/) for the layout snippet in each generator's template language, including how to derive `data-rosey-root`.

> **Note:** The script must be loaded as a module (`type="module"` or via a bundler `import`). It does not support `<script src="...">` without `type="module"`.

## Step 3: Configure `cloudcannon.config.yml`

For the connector to read and write translation data, each locale needs a `data_config` entry in your CloudCannon config. The key **must** follow the format `locales_{code}`:

```yaml
# cloudcannon.config.yml
data_config:
  locales_fr:
    path: rosey/locales/fr.json
  locales_de:
    path: rosey/locales/de.json
  locales_es:
    path: rosey/locales/es.json
```

This tells CloudCannon to expose these JSON files through its data API. The connector uses `api.dataset("locales_fr")` to access them, so the naming convention is important.

## Step 4: Add Rosey to your build

Add these scripts to `package.json`, keeping your own site build command in place of `eleventy`. `npm run build` then builds the site and translates it, with the same result on your machine and on CloudCannon.

```json
{
  "scripts": {
    "build": "rm -rf dist && eleventy && npm run rosey",
    "rosey": "npm run rosey:generate && npm run rosey:locales && npm run rosey:client && npm run rosey:build",
    "rosey:generate": "rosey generate --source dist",
    "rosey:locales": "rosey-cloudcannon-connector write-locales --rosey-dir rosey --build-dir dist",
    "rosey:client": "rosey-cloudcannon-connector install-client --build-dir dist",
    "rosey:build": "rm -rf _untranslated_site && mv dist _untranslated_site && rosey build --source _untranslated_site --dest dist --default-language en --default-language-at-root --exclusions \"\\.(html?)$\""
  }
}
```

| Script | What it does |
| --- | --- |
| `rosey:generate` | Generates Rosey's `base.json` from the built HTML |
| `rosey:locales` | Creates and updates the locale files, and writes the locale manifest |
| `rosey:client` | Copies the browser client to `dist/_rcc/client.mjs`, which Step 2 imports |
| `rosey:build` | Moves the build aside, then writes the translated site to `dist` |

Adjust `dist` and `--default-language en` if your SSG outputs to a different directory or uses a different source language. Add `_untranslated_site/` to your `.gitignore`.

**Empty the output folder at the start of `build`**, as `rm -rf dist` does here. Eleventy, Hugo and some others leave old files in place, so Rosey would find the `/fr/` pages from your last local build, treat them as pages your SSG built, and stop updating them. Astro empties it for you. On Hugo, use `hugo --cleanDestinationDir`.

**Check the build command in your CloudCannon site settings is `npm run build`.** An SSG command on its own, such as `eleventy`, skips Rosey.

`rosey:locales` and `rosey:client` are independent — if you generate locale files with your own script instead of `write-locales`, you still run `install-client` exactly as above. Both resolve the build directory the same way (`--build-dir`, else `ROSEY_SOURCE`, else `source:` in your Rosey config), so on a site whose Rosey config already sets `source: dist` you can drop the flag entirely.

`rosey:client` is only needed if your layout imports the client by URL. On a bundled framework using the bare specifier, omit it — `init` detects those and leaves it out. It must run before `rosey:build`, so the client is inside the tree Rosey copies through.

Steps that read the finished site, such as Pagefind, go after `npm run rosey` in `build`. Before it, they only see the default language.

### Bookshop sites

`@bookshop/generate` needs a file CloudCannon writes after the build command, so keep it in `.cloudcannon/postbuild`. Everything else goes in `build`.

### Why `--exclusions`?

Rosey's default exclusion regex (`\.(html?|json)$`) prevents JSON files from being copied through the build as assets. The `--exclusions "\.(html?)$"` override lets JSON files pass through, so `_rcc/locales.json` (the RCC locale manifest) and `_cloudcannon/info.json` (Bookshop component data) end up in the final output without any manual `cp` steps.

## What happens at runtime

When the page loads in CloudCannon's Visual Editor:

1. The script waits for the `cloudcannon:load` event
2. Acquires the CloudCannon JS API handle
3. Fetches `/_rcc/locales.json` to discover available locales
4. Finds the snapshot boundary (`[data-rcc]` element, or falls back to `<main>`)
5. Tracks all `[data-rosey]` elements (excluding `[data-rcc-ignore]`)
6. Pre-scans input configs from the original container
7. Injects a draggable locale switcher FAB (floating action button) in the bottom-right corner
8. Clicking the FAB opens a popover listing all available locales plus "Original"
9. Selecting a locale:
  - Clones the snapshot boundary and strips all CloudCannon editing infrastructure from the clone
  - Swaps the original container out, the clean clone in
  - Fetches locale data and creates inline ProseMirror editors on each translatable element
  - Edits are pushed directly to the locale JSON file via CloudCannon's data API
10. Selecting "Original" swaps the original container back in — CloudCannon's editing automatically reconnects

The FAB can be dragged anywhere on the page; its position persists across reloads via `localStorage`.

## Full Example: Astro Site

### `package.json`

```json
{
  "scripts": {
    "build": "astro build && npm run rosey",
    "rosey": "npm run rosey:generate && npm run rosey:locales && npm run rosey:build",
    "rosey:generate": "rosey generate --source dist",
    "rosey:locales": "rosey-cloudcannon-connector write-locales --rosey-dir rosey --build-dir dist",
    "rosey:build": "rm -rf _untranslated_site && mv dist _untranslated_site && rosey build --source _untranslated_site --dest dist --default-language en --default-language-at-root --exclusions \"\\.(html?)$\""
  },
  "dependencies": {
    "astro": "^5.0.0",
    "rosey": "^2.3.10",
    "rosey-cloudcannon-connector": "2.1.0"
  }
}
```

No `install-client` here: this example takes the bundled path above, so Vite pulls the client in at build time. Any generator that doesn't bundle needs the `install-client` step — see [SSG Setup](/docs/ssg-setup/).

### `src/layouts/Layout.astro`

```astro
---
// your frontmatter
---
<html lang="en">
  <head><!-- ... --></head>
  <body>
    <div data-rcc>
      <nav>
        <a data-rosey="nav:home" href="/">Home</a>
        <a data-rosey="nav:about" href="/about">About</a>
      </nav>
      <main>
        <slot />
      </main>
      <footer>
        <p data-rosey="footer:copyright">&copy; 2025 My Company</p>
      </footer>
    </div>
    <script>
      if (window?.inEditorMode) {
        import("rosey-cloudcannon-connector");
      }
    </script>
  </body>
</html>
```

The `data-rcc` wrapper includes navigation and footer so their translatable content appears in the locale switcher. If you only need to translate content inside `<main>`, you can omit the wrapper — the connector falls back to `<main>` automatically. See [Configuration: Snapshot boundary](/docs/configuration/#snapshot-boundary) for details.

### `cloudcannon.config.yml`

```yaml
data_config:
  locales_fr:
    path: rosey/locales/fr.json
  locales_de:
    path: rosey/locales/de.json
```

### A page with translatable content

```astro
---
layout: ../layouts/Layout.astro
title: Home
---
<section data-rosey-ns="hero">
  <h1 data-rosey="title">Welcome to Sendit</h1>
  <p data-rosey="subtitle">Email marketing made easy</p>
</section>

<section data-rosey-ns="features">
  <h2 data-rosey="heading">Features</h2>
  <p data-rosey="description">Everything you need to grow your business</p>
</section>
```

With `data-rosey-root` on `<main>` in the layout (or on the page itself), the resolved keys would be namespaced further — see [Tagging Content](/docs/tagging-content/) for full details.
