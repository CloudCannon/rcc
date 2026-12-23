---
_schema: docs
permalink: /docs/tagging-content/
title: "Tagging Content"
layout: layouts/page.html
eleventyNavigation:
  key: "Tagging Content"
  order: 1
tags: "guides"
SEO_options:
  title:
  image:
  description:
draft: false
---
The connector works with [Rosey's](https://rosey.app/) `data-rosey` attribute system. Any HTML element tagged with `data-rosey` becomes translatable — both in Rosey's build-time translation pipeline and in the connector's Visual Editor integration.

## Manual tagging

Add `data-rosey` to any element that contains translatable text. The attribute value is the translation key:

```html
<h1 data-rosey="hero-title">Welcome to my site</h1>
<p data-rosey="hero-subtitle">The best site on the internet</p>
```

### Choosing good keys

There are three common ways to choose keys:

- **Descriptive names (recommended):** such as `homepage:hero-title`. They're easy to read, and when the source text changes, the translation is flagged as [stale](/docs/stale-translations/).
- **The text itself:** such as a slug of the heading. Changed text gets a new key, so it shows as untranslated instead of stale, and the next build removes the old translation.
- **UUIDs:** best for arrays that editors manage in CloudCannon. The key stays the same when items are edited or reordered, but is harder to read in the locale file.

#### UUIDs for array items

Add a hidden input with [`instance_value: UUID`](https://cloudcannon.com/documentation/developer-reference/configuration-file/types/_inputs/*/instance_value/) to the item's structure, and CloudCannon fills it in when an editor adds an item:

```yaml
# cloudcannon.config.yml
_inputs:
  _uuid:
    type: text
    hidden: true
    instance_value: UUID
```

Use the UUID as a namespace, with a descriptive key on each element:

```astro
<div data-rosey-ns="features">
  {features.map((feature) => (
    <div data-rosey-ns={feature._uuid}>
      <h3 data-rosey="title">{feature.title}</h3>
      <p data-rosey="description">{feature.description}</p>
    </div>
  ))}
</div>
<!-- key: features:6ec0bd7f-11c0-43da-...:title -->
```

Store the UUID in your content. One generated in the template changes on every build, which loses the translations.

For a working example, see the [Rosey Astro Starter](https://github.com/CloudCannon/rosey-astro-starter).

### Key uniqueness and stability

Elements with the same key share one translation, so only reuse a key for the same text. Keep keys the same between builds: if a key changes, its translation is left behind on the old one.

Don't use array positions in keys:

```html
<!-- Fragile: index-based keys shift when items are inserted or reordered -->
<div data-rosey-ns="features">
  <div data-rosey-ns="0"><h3 data-rosey="title">Fast</h3></div>
  <div data-rosey-ns="1"><h3 data-rosey="title">Secure</h3></div>
</div>
<!-- keys: features:0:title, features:1:title -->
```

Inserting a card shifts every key after it, so those cards show the wrong translation and may be flagged as stale. Use a name, slug or UUID stored with the item instead:

```html
<!-- Stable: keys survive insertions and reordering -->
<div data-rosey-ns="features">
  <div data-rosey-ns="fast"><h3 data-rosey="title">Fast</h3></div>
  <div data-rosey-ns="secure"><h3 data-rosey="title">Secure</h3></div>
</div>
<!-- keys: features:fast:title, features:secure:title -->
```

### Elements with no locale entry yet

You can translate new content in the Visual Editor before the next build. An element whose key isn't in the locale file yet shows the source text, and your first edit adds an entry for it. [Stale detection](/docs/stale-translations/) then works as usual. A key that has changed also gets a new entry this way, with no warning, so keep your keys [stable](#key-uniqueness-and-stability).

### Array items inside a component: keep `data-rosey-ns` live

When an array is inside a component, the Visual Editor may add an item by copying an existing one without re-rendering it. Until you reload, the new item has the same `data-rosey-ns` as the one it was copied from, so the two share translations.

To fix this, make each item its own registered component. Put `data-component` on the `array-item` element, and `data-rosey-ns` on the root of the item's component.

### Works with CloudCannon editable regions

If you're using CloudCannon's editable region custom elements, `data-rosey` can go right on them:

```html
<editable-text data-editable="text" data-prop="title" data-rosey="hero:title">
  Welcome to my site
</editable-text>
```

#### Rich text regions: tag the region, not its contents

For a rich text region — `data-editable="source"`, or a `text` region with `data-type="text"`/`"block"` — `data-rosey` belongs on the region element itself, never on a block inside it:

```html
<!-- Do this: the key is on the region element -->
<div
  data-editable="source"
  data-path="src/pages/about.astro"
  data-key="description"
  data-rosey="about:description">
  <p>We're a small team passionate about <strong>building great websites</strong>.</p>
</div>

<!-- Not this: the key is on markup CloudCannon owns -->
<div
  data-editable="source"
  data-path="src/pages/about.astro"
  data-key="description">
  <p data-rosey="about:description">We're a small team…</p>
</div>
```

CloudCannon can't keep a `data-rosey` on a block inside the region when it saves, so it reports the element as uneditable. Attributes on the region itself are left alone. Use one key per region: the translation is all the HTML inside it, and editors get a rich text editor for it in the locale view.

Don't work around this with a `_snippets` entry. It turns the key into a field that editors can change, and duplicating the content duplicates the key.

## Key namespacing

Rosey keys can be namespaced with attributes on the `data-rosey` element itself or on any of its parents. The connector starts at the element and walks up the DOM, collecting namespace segments to build a fully qualified key.

### `data-rosey-ns`

Adds a namespace segment to the element's own key and all child keys:

```html
<section data-rosey-ns="hero">
  <h1 data-rosey="title">Welcome</h1>
  <!-- Resolved key: hero:title -->
</section>
```

### `data-rosey-root`

Sets the root prefix for the element's own key and all child keys, and stops further upward traversal:

```html
<main data-rosey-root="index">
  <section data-rosey-ns="hero">
    <h1 data-rosey="title">Welcome</h1>
    <!-- Resolved key: index:hero:title -->
  </section>
</main>
```

### On the keyed element

Both attributes work on the same element as `data-rosey`, so a single element doesn't need a wrapper. When both are on one element, the root comes first:

```html
<main data-rosey-root="index">
  <h2 data-rosey-ns="features" data-rosey="heading">Features</h2>
  <!-- Resolved key: index:features:heading -->
  <p data-rosey-root="common" data-rosey-ns="cta" data-rosey="label">Sign up</p>
  <!-- Resolved key: common:cta:label -->
</main>
```

### Combined example

```html
<body>
  <main data-rosey-root="index">
    <section data-rosey-ns="hero">
      <h1 data-rosey="title">Welcome</h1>
      <!-- key: index:hero:title -->
      <p data-rosey="subtitle">The best site</p>
      <!-- key: index:hero:subtitle -->
    </section>
    <section data-rosey-ns="features">
      <h2 data-rosey="heading">Features</h2>
      <!-- key: index:features:heading -->
    </section>
  </main>
</body>
```

The resulting locale file entries:

```json
{
  "index:hero:title": { "original": "Welcome", "value": "..." },
  "index:hero:subtitle": { "original": "The best site", "value": "..." },
  "index:features:heading": { "original": "Features", "value": "..." }
}
```

### Resetting the namespace

Setting `data-rosey-root=""` (empty string) resets the namespace. Child keys won't inherit anything from above:

```html
<main data-rosey-root="index">
  <div data-rosey-root="">
    <p data-rosey="standalone">This key is just "standalone"</p>
  </div>
</main>
```

## Shared content across pages

If the same text appears on multiple pages (e.g. navigation, footer), use consistent namespacing so the translations are shared. For example, give your header a namespace that resolves to the same key regardless of which page it's on:

```html
<header data-rosey-root="common">
  <nav data-rosey-ns="nav">
    <a data-rosey="home" href="/">Home</a>
    <!-- key: common:nav:home — same on every page -->
  </nav>
</header>
```

Since the header lives outside the [snapshot boundary](/docs/configuration/#snapshot-boundary), it won't be affected by locale switching in the Visual Editor. Rosey still translates it at build time.

## Text rendered by JavaScript

Rosey translates the built HTML. If a framework such as React then renders the same text in the browser, it replaces the translation with the original.

Keep translatable text in static HTML, outside hydrated components. If it has to be inside one, have the component read the locale file and work out the locale from the page URL, as in [this React and Astro example](https://github.com/tomrcc/rosey-and-react-demo).

## Automatic tagging

v2 does not include an auto-tagger (the `data-rosey-tagger` attribute from v1 is not supported). If you previously relied on auto-tagging for markdown content rendered to HTML at build time, you'll need to add `data-rosey` attributes manually to your templates.

For content coming from markdown that you can't tag at the source level, consider:

- Adding `data-rosey` to the wrapper element in your layout that receives the rendered markdown
- Writing a build-step script that walks the built HTML and tags elements (similar to what v1's tagger did)
- Translating large sections of text (like the body content of a page) via a [split-by-directory](/docs/split-by-directory/) approach instead of using Rosey

See [Migrating from v1](/docs/migration-from-v1/) if you're upgrading from RCC v1 and used the auto-tagger.
