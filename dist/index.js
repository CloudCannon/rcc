"use strict";

// src/logger.ts
var verbose = null;
function isVerbose() {
  if (verbose === null) {
    verbose = !!document.querySelector("[data-rcc-verbose]");
  }
  return verbose;
}
function log(...args) {
  if (isVerbose()) {
    console.log("RCC:", ...args);
  }
}
function warn(...args) {
  console.warn("RCC:", ...args);
}

// src/bookshop.ts
var originalBookshopUpdate = null;
function pauseBookshop() {
  const bsl = window.bookshopLive;
  if (!bsl) {
    log(
      "pauseBookshop: window.bookshopLive not found (not a Bookshop site, or not loaded yet)"
    );
    return;
  }
  if (typeof bsl.update !== "function") {
    log("pauseBookshop: bookshopLive.update is not a function");
    return;
  }
  if (originalBookshopUpdate) {
    log("pauseBookshop: already paused");
    return;
  }
  originalBookshopUpdate = bsl.update.bind(bsl);
  bsl.update = async () => false;
  log("Paused Bookshop live editing");
}
function resumeBookshop() {
  if (!originalBookshopUpdate) {
    log("resumeBookshop: nothing to resume (was not paused)");
    return;
  }
  const bsl = window.bookshopLive;
  if (!bsl) {
    warn("resumeBookshop: window.bookshopLive disappeared \u2014 cannot restore");
    originalBookshopUpdate = null;
    return;
  }
  bsl.update = originalBookshopUpdate;
  originalBookshopUpdate = null;
  log("Resumed Bookshop live editing");
}
function stripCmsBindForRerender(container) {
  const bound = container.querySelectorAll("[data-cms-bind]");
  for (const el of bound) el.removeAttribute("data-cms-bind");
  if (bound.length) {
    log(
      `Stripped data-cms-bind from ${bound.length} element(s) to force fresh overlays`
    );
  }
  forceBookshopRerender();
}
function forceBookshopRerender() {
  const cc = window.CloudCannon;
  const bsl = window.bookshopLive;
  if (!bsl || typeof bsl.update !== "function") {
    if (typeof cc?.refreshInterface === "function") {
      requestAnimationFrame(() => {
        cc.refreshInterface();
        log(
          "Called deferred CloudCannon.refreshInterface() (non-Bookshop site)"
        );
      });
    }
    return;
  }
  if (typeof cc?.value !== "function" || typeof cc?.refreshInterface !== "function") {
    log(
      "forceBookshopRerender: CloudCannon API incomplete, panels will restore on next update"
    );
    return;
  }
  setTimeout(async () => {
    try {
      const data = await cc.value({
        keepMarkdownAsHTML: false,
        preferBlobs: true
      });
      const options = window.bookshopLiveOptions || {};
      const rendered = await bsl.update(data, options);
      if (rendered) {
        cc.refreshInterface();
        log(
          "Forced Bookshop re-render + refreshInterface() to restore component panels"
        );
      } else {
        log(
          "Bookshop re-render was throttled, panels will restore on next update"
        );
      }
    } catch (e) {
      warn("Failed to force Bookshop re-render:", e);
    }
  }, 0);
}

// src/clean-clone.ts
var CC_CUSTOM_ELEMENTS = [
  "EDITABLE-TEXT",
  "EDITABLE-SOURCE",
  "EDITABLE-IMAGE",
  "EDITABLE-COMPONENT",
  "EDITABLE-ARRAY-ITEM"
];
var BLOCK_LEVEL_SELECTOR = "address, article, aside, blockquote, details, dialog, dd, div, dl, dt, fieldset, figcaption, figure, footer, form, h1, h2, h3, h4, h5, h6, header, hgroup, hr, li, main, nav, ol, p, pre, section, table, ul";
function isBlockType(dataType) {
  return dataType === "block";
}
function inferElementType(el) {
  return el.querySelector(BLOCK_LEVEL_SELECTOR) !== null ? "block" : "span";
}
function resolveElementType(el) {
  return isBlockType(el.dataset.type) ? "block" : inferElementType(el);
}
function resolveEditorElementType(el, isRichText) {
  if (el.dataset.type) return el.dataset.type;
  if (isRichText) return inferElementType(el) === "block" ? "block" : "text";
  return "span";
}
function cleanClone(root) {
  stripCCAttributes(root);
  root.querySelectorAll("*").forEach((el) => {
    if (el instanceof HTMLElement) stripCCAttributes(el);
  });
  replaceCustomElements(root);
  stripBookshopComments(root);
  const roseyEls = root.querySelectorAll("[data-rosey]").length;
  log(`cleanClone: ${roseyEls} [data-rosey] element(s)`);
}
function stripBookshopComments(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const toRemove = [];
  while (walker.nextNode()) {
    const comment = walker.currentNode;
    if (comment.data.includes("bookshop-live")) {
      toRemove.push(comment);
    }
  }
  for (const node of toRemove) node.remove();
  if (toRemove.length > 0) {
    log(`Stripped ${toRemove.length} Bookshop comment(s) from clone`);
  }
}
function stripCCAttributes(el) {
  el.removeAttribute("data-editable");
  el.removeAttribute("data-prop");
  el.removeAttribute("data-cms-bind");
  for (const attr of Array.from(el.attributes)) {
    if (attr.name.startsWith("data-prop-")) {
      el.removeAttribute(attr.name);
    }
  }
  el.removeAttribute("contenteditable");
  el.classList.remove("ProseMirror");
}
function replaceCustomElements(root) {
  for (const tag of CC_CUSTOM_ELEMENTS) {
    const els = root.querySelectorAll(tag);
    for (const el of els) {
      let replacementTag = "div";
      if (tag === "EDITABLE-TEXT" && el instanceof HTMLElement) {
        replacementTag = resolveElementType(el) === "block" ? "div" : "span";
      }
      const replacement = document.createElement(replacementTag);
      for (const attr of Array.from(el.attributes)) {
        if (attr.name === "data-prop" || attr.name.startsWith("data-prop-"))
          continue;
        if (attr.name === "data-editable") continue;
        replacement.setAttribute(attr.name, attr.value);
      }
      replacement.innerHTML = el.innerHTML;
      el.replaceWith(replacement);
    }
  }
}

// src/locales.ts
var RTL_LOCALES = /* @__PURE__ */ new Set([
  "ar",
  "he",
  "fa",
  "ur",
  "ps",
  "sd",
  "yi",
  "ku",
  "ckb",
  "dv",
  "ug"
]);
function isRtlLocale(locale) {
  return RTL_LOCALES.has(locale.split("-")[0].toLowerCase());
}
async function discoverLocales() {
  try {
    const res = await fetch("/_rcc/locales.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const locales = data?.locales;
    if (!Array.isArray(locales) || locales.length === 0) {
      throw new Error("manifest missing locales array");
    }
    log("Discovered locales from manifest:", locales);
    return locales;
  } catch {
  }
  warn(
    "Could not load /_rcc/locales.json. Ensure write-locales ran with --build-dir pointing to your build output directory."
  );
  return null;
}

// src/rosey-key.ts
function resolveRoseyKey(el) {
  const localKey = el.getAttribute("data-rosey");
  if (!localKey) return null;
  const parts = [];
  let current = el;
  while (current) {
    const ns = current.getAttribute("data-rosey-ns");
    if (ns !== null) parts.push(ns);
    const root = current.getAttribute("data-rosey-root");
    if (root !== null) {
      if (root) parts.push(root);
      break;
    }
    current = current.parentElement;
  }
  parts.reverse();
  return [...parts, localKey].join(":");
}

// src/serializer-noise.ts
function collapseSerializerNoise(s) {
  return s.replace(/>\s+</g, "><").replace(/<br\b[^>]*>/gi, " ").replace(/\s+/g, " ").trim();
}
function compareKey(s, unwrapLooseListItems2) {
  return collapseSerializerNoise(
    unwrapLooseListItems2(s.replace(/>\s+</g, "><"))
  );
}
var BLOCK_TAG = /<\/?(?:address|article|aside|blockquote|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hgroup|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul)\b[^>]*>/gi;
function padBlockBoundaries(html) {
  return html.replace(BLOCK_TAG, " $& ");
}

// src/state.ts
var tracked = [];
var state = {
  currentLocale: null,
  api: null,
  originalContainer: null,
  translationContainer: null,
  activeDataset: null,
  // CC fires change/delete on the File, not the Dataset, so the listeners live
  // on activeFile. change = external edit / own-write echo (debounced); delete
  // = Clear/Discard of pending changes, which must revert even a focused editor.
  activeFile: null,
  activeFileChangeListener: null,
  activeFileDeleteListener: null,
  // Watches the translation container for [data-rosey] elements CC adds or
  // re-keys after the initial switch pass (new array items, late-stamped ns).
  reconcileObserver: null,
  reconcileScheduled: false,
  // Guards against stale onChange fires: createTextEditableRegion has no
  // destroy(), so old editors stay alive. Each onChange captures its
  // generation; mismatches are no-ops.
  switchGeneration: 0,
  /** True while an async locale switch is running. Blocks re-entrant clicks. */
  switchInProgress: false,
  /** Cached count of stale tracked entries; drives the FAB stale badge. */
  staleCount: 0
};

// src/stale.ts
function updateStaleBadge() {
  const badge = document.getElementById("rcc-stale-badge");
  if (!badge) return;
  if (state.staleCount > 0) {
    badge.textContent = String(state.staleCount);
    badge.style.display = "flex";
  } else {
    badge.style.display = "none";
  }
}
function recountStale(resolved) {
  state.staleCount = tracked.filter((t) => t.stale).length;
  updateStaleBadge();
  if (resolved) {
    syncStaleList();
    removeStaleRow(resolved);
  } else {
    updateStaleList();
  }
  announceStaleStatus();
}
function announceStaleStatus() {
  const region = document.getElementById("rcc-stale-status");
  if (!region) return;
  let msg = "";
  if (state.currentLocale) {
    msg = state.staleCount > 0 ? outOfDateLabel(state.staleCount) : "All translations up to date";
  }
  if (region.textContent !== msg) region.textContent = msg;
}
function unwrapLooseListItems(s) {
  if (!s.includes("<li")) return s;
  const tpl = document.createElement("template");
  tpl.innerHTML = s;
  for (const li of tpl.content.querySelectorAll("li")) {
    const paras = [...li.children].filter((c) => c.tagName === "P");
    if (paras.length === 1)
      paras[0].replaceWith(...Array.from(paras[0].childNodes));
  }
  return tpl.innerHTML;
}
function normalizeSource(s) {
  return compareKey(s, unwrapLooseListItems);
}
function truncateText(text, max) {
  return text.length > max ? `${text.slice(0, max)}\u2026` : text;
}
function outOfDateLabel(n) {
  return `${n} translation${n === 1 ? "" : "s"} out of date`;
}
function stripToText(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = padBlockBoundaries(html.replace(/<br\b[^>]*>/gi, " "));
  return (tmp.textContent ?? "").replace(/\s+/g, " ").trim();
}
function diffWords(oldText, newText) {
  const a = oldText ? oldText.split(" ") : [];
  const b = newText ? newText.split(" ") : [];
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i2 = n - 1; i2 >= 0; i2--) {
    for (let j2 = m - 1; j2 >= 0; j2--) {
      dp[i2][j2] = a[i2] === b[j2] ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: "equal", word: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: "removed", word: a[i++] });
    } else {
      ops.push({ type: "added", word: b[j++] });
    }
  }
  while (i < n) ops.push({ type: "removed", word: a[i++] });
  while (j < m) ops.push({ type: "added", word: b[j++] });
  return ops;
}
function renderInlineDiff(container, oldText, newText) {
  const runs = [];
  for (const op of diffWords(oldText, newText)) {
    const last = runs[runs.length - 1];
    if (last && last.type === op.type) last.words.push(op.word);
    else runs.push({ type: op.type, words: [op.word] });
  }
  runs.forEach((run, idx) => {
    if (idx > 0) container.appendChild(document.createTextNode(" "));
    const span = document.createElement("span");
    span.textContent = run.words.join(" ");
    if (run.type !== "equal") span.className = `rcc-${run.type}`;
    container.appendChild(span);
  });
}
function currentSourceHtml(t) {
  const built = t.baseOriginal;
  if (built == null) return t.originalContent;
  return stripToText(t.originalContent) !== stripToText(built) ? t.originalContent : built;
}
var caughtUpTimer = null;
var staleRows = /* @__PURE__ */ new WeakMap();
var listDirty = true;
function removeStaleRow(t) {
  const row = staleRows.get(t);
  staleRows.delete(t);
  if (!listDirty) row?.wrap.remove();
}
function relabelStaleRow(t, html) {
  if (listDirty || !t.stale) return;
  staleRows.get(t)?.relabel(truncateText(stripToText(html) || t.roseyKey, 48));
}
function showCaughtUp(panel) {
  const count = panel.querySelector("[data-rcc-panel-count]");
  if (count) count.textContent = "All caught up";
  const list = panel.querySelector("[data-rcc-stale-items]");
  if (list) {
    list.innerHTML = "";
    const done = document.createElement("div");
    done.className = "rcc-caught-up";
    done.textContent = "\u2713 Nothing needs review";
    list.appendChild(done);
  }
  const resolveAll = panel.querySelector("[data-rcc-resolve-all]");
  if (resolveAll) resolveAll.style.display = "none";
  caughtUpTimer = setTimeout(() => {
    panel.style.display = "none";
    caughtUpTimer = null;
  }, 1600);
}
function syncStaleChrome(count, panel) {
  const submenu = document.querySelector(
    `[data-rcc-stale-submenu="${state.currentLocale}"]`
  );
  if (count === 0) {
    if (submenu) {
      submenu.style.display = "none";
      submenu.setAttribute("aria-expanded", "false");
    }
    if (panel && !caughtUpTimer) {
      if (panel.style.display !== "none") showCaughtUp(panel);
      else panel.style.display = "none";
    }
    return;
  }
  if (caughtUpTimer) {
    clearTimeout(caughtUpTimer);
    caughtUpTimer = null;
  }
  if (submenu) {
    submenu.style.display = "flex";
    const countEl = submenu.querySelector(
      "[data-rcc-stale-count]"
    );
    if (countEl) countEl.textContent = outOfDateLabel(count);
  }
  if (!panel) return;
  const panelCount = panel.querySelector("[data-rcc-panel-count]");
  if (panelCount) panelCount.textContent = outOfDateLabel(count);
  const resolveAll = panel.querySelector("[data-rcc-resolve-all]");
  if (resolveAll) resolveAll.style.display = "block";
}
function syncStaleList() {
  const panel = document.getElementById("rcc-stale-panel");
  const allSubmenus = document.querySelectorAll(
    "[data-rcc-stale-submenu]"
  );
  for (const sub of allSubmenus) {
    if (sub.dataset.rccStaleSubmenu !== state.currentLocale) {
      sub.style.display = "none";
      sub.setAttribute("aria-expanded", "false");
    }
  }
  if (!state.currentLocale) {
    if (panel) panel.style.display = "none";
    return null;
  }
  const staleItems = tracked.filter((t) => t.stale);
  syncStaleChrome(staleItems.length, panel);
  if (staleItems.length === 0 || !panel) return null;
  if (panel.style.display === "none") {
    listDirty = true;
    return null;
  }
  return staleItems;
}
function rebuildStaleRows(items) {
  const list = document.querySelector("[data-rcc-stale-items]");
  if (!list) return;
  list.innerHTML = "";
  for (const t of items) list.appendChild(buildStaleRow(t));
  listDirty = false;
}
function updateStaleList() {
  const items = syncStaleList();
  if (items) rebuildStaleRows(items);
}
function flushStaleList() {
  if (!listDirty) return;
  const items = tracked.filter((t) => t.stale);
  if (items.length > 0) rebuildStaleRows(items);
}
function buildStaleRow(t) {
  const textPreview = truncateText(
    stripToText(t.element.innerHTML) || t.roseyKey,
    48
  );
  const itemWrap = document.createElement("div");
  itemWrap.className = "rcc-stale-item";
  const row = document.createElement("div");
  row.className = "rcc-stale-row";
  const scrollBtn = document.createElement("button");
  scrollBtn.type = "button";
  scrollBtn.setAttribute("aria-label", `Go to \u201C${textPreview}\u201D`);
  scrollBtn.className = "rcc-stale-goto";
  const preview = document.createElement("span");
  preview.textContent = textPreview;
  scrollBtn.appendChild(preview);
  scrollBtn.addEventListener("click", () => {
    t.element.scrollIntoView({ block: "center" });
    t.element.focus({ preventScroll: true });
  });
  const resolveBtn = document.createElement("button");
  resolveBtn.type = "button";
  resolveBtn.title = "Mark as reviewed";
  resolveBtn.setAttribute("aria-label", "Mark as reviewed");
  resolveBtn.className = "rcc-stale-resolve";
  resolveBtn.innerHTML = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.5 L4.5 9 L10 3"/></svg>';
  resolveBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (state.activeFile) resolveStale(t, state.activeFile);
  });
  const diff = document.createElement("div");
  diff.className = "rcc-stale-diff";
  diff.style.display = "none";
  const expandBtn = document.createElement("button");
  expandBtn.type = "button";
  expandBtn.setAttribute("aria-label", "Show what changed");
  expandBtn.setAttribute("aria-expanded", "false");
  expandBtn.className = "rcc-stale-expand";
  expandBtn.innerHTML = '<svg aria-hidden="true" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2 L8 6 L4 10"/></svg>';
  let diffBuilt = false;
  expandBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = diff.style.display === "none";
    diff.style.display = open ? "block" : "none";
    expandBtn.setAttribute("aria-expanded", String(open));
    if (open && !diffBuilt) {
      diffBuilt = true;
      const label = document.createElement("div");
      label.textContent = "Source change";
      label.className = "rcc-stale-diff-label";
      diff.appendChild(label);
      renderInlineDiff(
        diff,
        stripToText(t.localeOriginal ?? ""),
        stripToText(currentSourceHtml(t))
      );
    }
  });
  row.appendChild(scrollBtn);
  row.appendChild(expandBtn);
  row.appendChild(resolveBtn);
  itemWrap.appendChild(row);
  itemWrap.appendChild(diff);
  staleRows.set(t, {
    wrap: itemWrap,
    relabel: (text) => {
      preview.textContent = text;
      scrollBtn.setAttribute("aria-label", `Go to \u201C${text}\u201D`);
    }
  });
  return itemWrap;
}
function markStaleElement(t) {
  t.element.dataset.rccStale = "";
}
function computeStale(t, data) {
  const staleEnabled = t.hasLocaleEntry && data?._base_original != null && data?.original != null;
  if (!staleEnabled) return false;
  const original = data?.original ?? "";
  const baseStale = normalizeSource(data?._base_original ?? "") !== normalizeSource(original);
  const liveStale = stripToText(t.originalContent) !== stripToText(original);
  return baseStale || liveStale;
}
function clearStaleMarking(t) {
  t.stale = false;
  delete t.element.dataset.rccStale;
}
function refreshStale(t, data) {
  if (computeStale(t, data)) {
    t.stale = true;
    markStaleElement(t);
  } else {
    clearStaleMarking(t);
  }
}
function unmarkStaleElement(t) {
  clearStaleMarking(t);
  recountStale(t);
}
function resolveStale(t, file) {
  if (!t.stale) return;
  const current = currentSourceHtml(t);
  log(`[${t.roseyKey}] Resolving stale \u2014 original/_base_original \u2190 source`);
  file.data.set({ slug: `${t.roseyKey}.original`, value: current });
  file.data.set({ slug: `${t.roseyKey}._base_original`, value: current });
  t.localeOriginal = current;
  t.baseOriginal = current;
  unmarkStaleElement(t);
}

// src/ui/hide-controls.ts
function hideOpenToolbars() {
  const visible = "ProseMirror-controls--visible";
  for (const toolbar of document.querySelectorAll(
    `#cms-controls-wrapper > .${visible}`
  )) {
    toolbar.classList.remove(visible);
  }
}
function setLocaleControlsHidden(locale) {
  const root = document.documentElement;
  if (locale) root.setAttribute("data-rcc-locale-active", locale);
  else root.removeAttribute("data-rcc-locale-active");
}

// src/ui/hide-controls.css
var hide_controls_default = `/* biome-ignore-all lint/complexity/noImportantStyles: has to beat CloudCannon's and the site's own styles */

/* Hide all CC control gizmos while a locale is active. The overlay family is
   the Bookshop/data-cms-bind layer; RCC strips data-cms-bind and pauses
   Bookshop, so none of it belongs to the translation root \u2014 hide page-wide. */
html[data-rcc-locale-active] editable-array-item-controls,
html[data-rcc-locale-active] editable-component-controls,
html[data-rcc-locale-active] editable-region-button,
html[data-rcc-locale-active] editable-region-error-card,
html[data-rcc-locale-active] [class*="c-cloudcannon-editor-overlay"] {
	display: none !important;
}

/* Remove CC outlines on editable regions OUTSIDE the translation root.
   Visual-only \u2014 the elements stay rendered so their text is not hidden. */
html[data-rcc-locale-active]
:is(
	editable-text,
	editable-source,
	editable-image,
	editable-component,
	editable-array-item,
	editable-snippet,
	[data-editable="text"],
	[data-editable="source"],
	[data-editable="image"],
	[data-editable="component"],
	[data-editable="array-item"]
):not([data-rcc-translation-root] *) {
	outline: none !important;
}

/* CloudCannon forces a page layout for every text editor toolbar it creates, and
   leaves toolbars behind when their editor goes. Hiding the container while it's
   idle keeps that cheap. Applies in Original too, where CC recreates editors.
   Anything else in the container, like a snippet menu, keeps it visible. */
#cms-controls-wrapper:not(
		:has(> .ProseMirror-controls--visible, > :not(.ProseMirror-controls))
	) {
	display: none !important;
}

/* Outline the translatable regions (cleanClone stripped the markup CC's own
   CSS targets). Reuse CC's --ccve-* highlight vars to match its yellow
   highlighted state; hex fallbacks cover when those vars don't resolve here. */
html[data-rcc-locale-active] [data-rcc-translation-root]
	[data-rosey]:not([data-rcc-ignore]):not([data-rcc-stale]):not(
		[data-rcc-empty]
	) {
	outline: var(--ccve-editable-outline-width, 2px) solid
		var(--ccve-color-sol, #f7c948) !important;
	outline-offset: calc(var(--ccve-editable-outline-width, 2px) * -1) !important;
}

/* Out-of-date translations swap the solid yellow outline for the dashed ring.
   An outline can only be one colour, so the ring is four edge gradients drawn
   inside the box, like CC's own negative outline offset: grey dashes for "out of
   date", CC's editable yellow for "still editable".
   No background fill \u2014 a tint has to sit behind the site's own text. One dash
   period per tile, repeated: the raster is size-independent, so every stale
   element on the page shares it however wide it is. */
html[data-rcc-locale-active] [data-rcc-translation-root]
	[data-rosey][data-rcc-stale] {
	--rcc-stale-dash:
		var(--rcc-stale-accent) 0 6px, transparent 6px 10px,
		var(--ccve-color-sol, #f7c948) 10px 16px, transparent 16px 20px;
	background-image:
		repeating-linear-gradient(90deg, var(--rcc-stale-dash)),
		repeating-linear-gradient(90deg, var(--rcc-stale-dash)),
		repeating-linear-gradient(180deg, var(--rcc-stale-dash)),
		repeating-linear-gradient(180deg, var(--rcc-stale-dash)) !important;
	background-position:
		0 0,
		0 100%,
		0 0,
		100% 0 !important;
	background-size:
		20px 2px,
		20px 2px,
		2px 20px,
		2px 20px !important;
	background-repeat: repeat-x, repeat-x, repeat-y, repeat-y !important;
}

/* ProseMirror re-wraps tight list items (<li>text</li>) as <li><p>text</p></li>;
   the injected <p> picks up the default paragraph margin and the list goes
   loose \u2014 the obvious shift on locale switch. No !important, so a site that
   deliberately styles loose lists (higher specificity) keeps them. */
html[data-rcc-locale-active] [data-rcc-translation-root] :is(li, dd, dt) > p {
	margin-block: 0;
}
`;

// src/ui/switcher.css
var switcher_default = `/* biome-ignore-all lint/complexity/noImportantStyles: has to beat the site's own styles */

/* Every rule starts with one of the switcher's IDs and uses !important, so site
   styles can't get in. The exceptions are properties an animation or the script
   changes, because !important would override those too: display, position
   offsets, transform and opacity. */

/* Clears what a broad site rule, such as one on div or button, would add. The
   rules below win over it. SVGs are sized by their own attributes. */
#rcc-locale-switcher,
#rcc-locale-popover,
#rcc-stale-panel,
:is(#rcc-locale-switcher, #rcc-locale-popover, #rcc-stale-panel)
	:where(:not(svg, svg *)) {
	width: auto !important;
	min-width: auto !important;
	margin: 0 !important;
	padding: 0 !important;
	border: 0 !important;
	border-radius: 0 !important;
	background: none !important;
	font-weight: inherit !important;
	letter-spacing: normal !important;
	text-transform: none !important;
}

:is(#rcc-locale-switcher, #rcc-locale-popover, #rcc-stale-panel)
	:where(:not(svg, svg *)) {
	color: inherit !important;
	font-size: inherit !important;
	text-align: inherit !important;
}

/* --- Button ------------------------------------------------------------- */

#rcc-locale-switcher {
	position: fixed !important;
	z-index: 999999 !important;
	width: 48px !important;
	height: 48px !important;
	border-radius: 50% !important;
	cursor: pointer !important;
	user-select: none !important;
	touch-action: none !important;
	font-family: system-ui, sans-serif !important;
}

#rcc-locale-switcher.rcc-dragging {
	cursor: grabbing !important;
}

/* Everything visible sits on the face. Motion scales the face and not the
   button, whose measured box places the popover and the drag. */
#rcc-fab-face {
	position: absolute !important;
	inset: 0 !important;
	display: flex !important;
	align-items: center !important;
	justify-content: center !important;
	border-radius: 50% !important;
	background: #ffffff !important;
	box-shadow:
		0 2px 12px rgba(0, 0, 0, 0.15),
		0 1px 3px rgba(0, 0, 0, 0.1) !important;
	transition: box-shadow 0.2s !important;
}

#rcc-locale-switcher:active #rcc-fab-face {
	box-shadow:
		0 4px 20px rgba(0, 0, 0, 0.2),
		0 2px 6px rgba(0, 0, 0, 0.12) !important;
}

@media (prefers-reduced-motion: no-preference) {
	#rcc-fab-face {
		transition:
			box-shadow 0.2s,
			transform 0.15s ease-out !important;
	}

	#rcc-locale-switcher:hover #rcc-fab-face {
		transform: translateY(-1px) scale(1.05);
	}

	#rcc-locale-switcher:active:not(.rcc-dragging) #rcc-fab-face {
		transform: scale(0.93);
	}
}

#rcc-fab-icon {
	display: flex !important;
	color: var(--rcc-blue) !important;
}

/* Rings around the button: a grey track and two blue arcs while a locale loads,
   and a full blue ring when it's ready. */
#rcc-fab-spinner,
#rcc-fab-ready {
	position: absolute !important;
	inset: -4px !important;
	box-sizing: border-box !important;
	border-radius: 50% !important;
	pointer-events: none !important;
}

#rcc-fab-ready {
	border: 3px solid var(--rcc-blue) !important;
	opacity: 0;
}

#rcc-fab-spinner > div {
	position: absolute !important;
	inset: 0 !important;
	box-sizing: border-box !important;
	border: 3px solid transparent !important;
	border-radius: 50% !important;
}

#rcc-fab-spinner > .rcc-track {
	border-color: #dbe3ec !important;
}

#rcc-fab-spinner > .rcc-arc {
	border-top-color: var(--rcc-blue) !important;
}

/* Locale code top right, stale count bottom left, clear of the caret. */
#rcc-fab-badge,
#rcc-stale-badge {
	position: absolute !important;
	align-items: center !important;
	justify-content: center !important;
	min-width: 16px !important;
	padding: 3px 5px !important;
	border-radius: 8px !important;
	color: #ffffff !important;
	font-size: 9px !important;
	font-weight: 700 !important;
	line-height: 1 !important;
	text-align: center !important;
	pointer-events: none !important;
}

#rcc-fab-badge {
	top: -4px !important;
	right: -4px !important;
	background: var(--rcc-blue) !important;
}

#rcc-stale-badge {
	bottom: -4px !important;
	left: -4px !important;
	background: var(--rcc-stale-accent) !important;
}

#rcc-fab-caret {
	position: absolute !important;
	right: -1px !important;
	bottom: -1px !important;
	display: flex !important;
	align-items: center !important;
	justify-content: center !important;
	width: 16px !important;
	height: 16px !important;
	border: 1px solid #e2e8f0 !important;
	border-radius: 50% !important;
	background: #ffffff !important;
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12) !important;
	color: #64748b !important;
	transition: transform 0.2s !important;
}

#rcc-locale-switcher[aria-expanded="true"] #rcc-fab-caret {
	transform: rotate(180deg);
}

/* Text only screen readers get. */
#rcc-stale-status,
#rcc-switch-status {
	position: absolute !important;
	width: 1px !important;
	height: 1px !important;
	margin: -1px !important;
	padding: 0 !important;
	overflow: hidden !important;
	border: 0 !important;
	clip: rect(0 0 0 0) !important;
	white-space: nowrap !important;
}

/* --- Cards: the locale menu and the stale panel -------------------------- */

#rcc-locale-popover,
#rcc-stale-panel {
	position: fixed !important;
	flex-direction: column !important;
	gap: 4px !important;
	padding: 8px !important;
	border-radius: 10px !important;
	background: #ffffff !important;
	box-shadow:
		0 4px 24px rgba(0, 0, 0, 0.12),
		0 1px 4px rgba(0, 0, 0, 0.08) !important;
	color: #1e293b !important;
	font-family: system-ui, sans-serif !important;
	font-size: 13px !important;
	font-weight: 400 !important;
	text-align: start !important;
}

#rcc-locale-popover {
	z-index: 999998 !important;
	min-width: 120px !important;
}

#rcc-stale-panel {
	z-index: 999997 !important;
	min-width: 200px !important;
	max-width: 260px !important;
	border-top: 3px solid var(--rcc-stale-accent) !important;
}

#rcc-locale-popover > .rcc-heading,
#rcc-stale-panel > .rcc-heading {
	padding: 4px 8px 2px !important;
	color: #6b7280 !important;
	font-size: 11px !important;
	font-weight: 600 !important;
	letter-spacing: 0.05em !important;
	text-transform: uppercase !important;
}

#rcc-stale-panel > .rcc-heading {
	color: var(--rcc-stale-text) !important;
}

/* --- Locale menu --------------------------------------------------------- */

/* A rotated square, so it picks up the card's exact background. */
#rcc-popover-pointer {
	position: absolute !important;
	width: 10px !important;
	height: 10px !important;
	border-radius: 2px !important;
	background: #ffffff !important;
	transform: rotate(45deg) !important;
}

#rcc-locale-popover .rcc-locale {
	display: block !important;
	width: 100% !important;
	padding: 8px 12px !important;
	border: none !important;
	border-radius: 6px !important;
	background: #f1f5f9 !important;
	color: #1e293b !important;
	cursor: pointer !important;
	font-size: 13px !important;
	font-weight: 400 !important;
	text-align: left !important;
	transition:
		background 0.15s,
		color 0.15s !important;
}

#rcc-locale-popover .rcc-locale:hover {
	background: #e2e8f0 !important;
}

#rcc-locale-popover .rcc-locale[aria-disabled="true"] {
	background: #f1f5f9 !important;
	cursor: not-allowed !important;
	opacity: 0.5 !important;
}

#rcc-locale-popover .rcc-locale[aria-current="true"] {
	background: var(--rcc-blue) !important;
	color: #ffffff !important;
	font-weight: 600 !important;
}

#rcc-locale-popover .rcc-stale-toggle {
	align-items: center !important;
	gap: 4px !important;
	width: 100% !important;
	padding: 4px 12px 2px !important;
	border: none !important;
	background: transparent !important;
	color: var(--rcc-stale-text) !important;
	cursor: pointer !important;
	font-family: system-ui, sans-serif !important;
	font-size: 10px !important;
	text-align: left !important;
	user-select: none !important;
}

#rcc-locale-popover .rcc-stale-chevron {
	display: inline-flex !important;
	line-height: 1 !important;
	transition: transform 0.2s !important;
}

#rcc-locale-popover .rcc-stale-toggle[aria-expanded="true"] .rcc-stale-chevron {
	transform: rotate(90deg);
}

#rcc-locale-popover .rcc-stale-count {
	font-weight: 600 !important;
	letter-spacing: 0.03em !important;
}

/* --- Stale panel ---------------------------------------------------------- */

#rcc-stale-panel > .rcc-stale-items {
	display: flex !important;
	flex-direction: column !important;
	gap: 1px !important;
	max-height: 240px !important;
	overflow-y: auto !important;
}

#rcc-stale-panel .rcc-stale-item {
	display: flex !important;
	flex-direction: column !important;
	border-radius: 4px !important;
}

#rcc-stale-panel .rcc-stale-row {
	display: flex !important;
	align-items: stretch !important;
	border-radius: 4px !important;
	transition: background 0.15s !important;
}

#rcc-stale-panel .rcc-stale-row:hover {
	background: #f1f5f9 !important;
}

#rcc-stale-panel .rcc-stale-goto {
	display: flex !important;
	flex: 1 !important;
	align-items: center !important;
	min-width: 0 !important;
	padding: 7px 8px !important;
	border: none !important;
	background: transparent !important;
	color: #1e293b !important;
	cursor: pointer !important;
	font-family: system-ui, sans-serif !important;
	font-size: 12px !important;
	text-align: left !important;
}

#rcc-stale-panel .rcc-stale-goto > span {
	overflow: hidden !important;
	text-overflow: ellipsis !important;
	white-space: nowrap !important;
}

/* Grey dark enough to read as a control, not decoration. */
#rcc-stale-panel .rcc-stale-expand,
#rcc-stale-panel .rcc-stale-resolve {
	display: flex !important;
	flex-shrink: 0 !important;
	align-items: center !important;
	justify-content: center !important;
	border: none !important;
	background: transparent !important;
	color: #94a3b8 !important;
	cursor: pointer !important;
}

#rcc-stale-panel .rcc-stale-expand {
	padding: 0 4px !important;
	transition: transform 0.15s !important;
}

#rcc-stale-panel .rcc-stale-expand[aria-expanded="true"] {
	transform: rotate(90deg);
}

#rcc-stale-panel .rcc-stale-resolve {
	padding: 0 8px !important;
	border-radius: 4px !important;
	transition:
		color 0.15s,
		background 0.15s !important;
}

#rcc-stale-panel .rcc-stale-resolve:is(:hover, :focus) {
	background: var(--rcc-blue-tint) !important;
	color: var(--rcc-blue) !important;
}

/* What changed in the source: added words green, removed ones struck through. */
#rcc-stale-panel .rcc-stale-diff {
	padding: 0 8px 8px !important;
	font-size: 11px !important;
	line-height: 1.5 !important;
	word-break: break-word !important;
}

#rcc-stale-panel .rcc-stale-diff-label {
	margin-bottom: 3px !important;
	color: #9ca3af !important;
	font-size: 9px !important;
	letter-spacing: 0.05em !important;
	text-transform: uppercase !important;
}

#rcc-stale-panel .rcc-added {
	border-radius: 2px !important;
	background: #dcfce7 !important;
	color: #15803d !important;
}

#rcc-stale-panel .rcc-removed {
	color: #9ca3af !important;
	text-decoration: line-through !important;
}

#rcc-stale-panel .rcc-caught-up {
	padding: 8px !important;
	color: #64748b !important;
	font-size: 12px !important;
	text-align: left !important;
}

#rcc-stale-panel > .rcc-resolve-all {
	width: 100% !important;
	margin-top: 4px !important;
	padding: 6px 10px !important;
	border: none !important;
	border-radius: 5px !important;
	background: var(--rcc-blue) !important;
	color: #ffffff !important;
	cursor: pointer !important;
	font-family: system-ui, sans-serif !important;
	font-size: 11px !important;
	font-weight: 600 !important;
	text-align: center !important;
	transition: background 0.15s !important;
}

#rcc-stale-panel > .rcc-resolve-all:hover {
	background: var(--rcc-blue-dark) !important;
}

@media (prefers-reduced-motion: reduce) {
	#rcc-fab-caret,
	#rcc-locale-popover .rcc-stale-chevron,
	#rcc-stale-panel .rcc-stale-expand {
		transition: none !important;
	}
}
`;

// src/ui/theme.css
var theme_default = '/* Shared by the switcher and the markings on the page. */\n:root {\n	/* CloudCannon brand blue. Reserved for actions and the active locale. */\n	--rcc-blue: #034ad8;\n	--rcc-blue-dark: #0239a8;\n	/* Hover on blue-actioned controls. */\n	--rcc-blue-tint: rgba(3, 74, 216, 0.08);\n	/* Stale is neutral slate rather than a warning colour: out-of-date is a\n	   status, and the only action in that panel is the blue "Mark all as\n	   reviewed". */\n	--rcc-stale-accent: #334155;\n	--rcc-stale-text: #475569;\n}\n';

// src/ui/styles.ts
var STYLE_ID = "rcc-styles";
function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = [theme_default, hide_controls_default, switcher_default].join("\n");
  document.head.appendChild(style);
}

// src/ui/motion.ts
function prefersReducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function stopMotion(el) {
  for (const animation of el.getAnimations()) {
    if (!(animation instanceof CSSTransition)) animation.cancel();
  }
}
function animate(el, keyframes, options) {
  stopMotion(el);
  return prefersReducedMotion() ? null : el.animate(keyframes, options);
}

// src/ui/switcher.ts
var FAB_STORAGE_KEY = "rcc-fab-position";
var CHEVRON_DOWN = [
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="8" height="8" viewBox="0 0 8 8"',
  ' fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">',
  '<path d="M1.5 3 L4 5.5 L6.5 3"/>',
  "</svg>"
].join("");
var TRANSLATE_ICON = [
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"',
  ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
  '<path d="M4 5h8"/><path d="M8 5V3"/>',
  '<path d="M4.5 5c1 4 4 8 7.5 10"/><path d="M12 5c-1 3-3 6-7.5 10"/>',
  '<path d="M14.5 19l2.5-6 2.5 6"/><path d="M15.5 17h3"/>',
  "</svg>"
].join("");
function isActiveLocale(btn) {
  return (btn.dataset.locale ?? null) === (state.currentLocale ?? "");
}
function updateButtonStates() {
  const buttons = document.querySelectorAll(
    "#rcc-locale-popover button[data-locale]"
  );
  for (const btn of buttons) {
    const isActive = isActiveLocale(btn);
    if (isActive) btn.setAttribute("aria-current", "true");
    else btn.removeAttribute("aria-current");
  }
  const fabEl = document.getElementById("rcc-locale-switcher");
  if (fabEl) {
    const loc = state.currentLocale ? state.currentLocale.toUpperCase() : "Original";
    fabEl.setAttribute("aria-label", `Translation locale switcher \u2014 ${loc}`);
  }
  const badge = document.getElementById("rcc-fab-badge");
  if (badge) {
    if (state.currentLocale) {
      const label = state.currentLocale.toUpperCase();
      const changed = badge.textContent !== label || badge.style.display === "none";
      badge.textContent = label;
      badge.style.display = "flex";
      if (changed) {
        animate(
          badge,
          [
            { transform: "scale(0.4)" },
            { transform: "scale(1.2)", offset: 0.6 },
            { transform: "scale(1)" }
          ],
          { duration: 260, easing: "ease-out" }
        );
      }
    } else {
      badge.style.display = "none";
    }
  }
}
function languageName(locale) {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(locale) ?? locale;
  } catch {
    return locale.toUpperCase();
  }
}
var SPIN_MS = 1400;
var READY_MS = 600;
var READY_COVERED = 0.25;
function setSpinning(spinning) {
  const spinner = document.getElementById("rcc-fab-spinner");
  const icon = document.getElementById("rcc-fab-icon");
  if (!spinner || !icon) return;
  const arcs = spinner.querySelectorAll(".rcc-arc");
  for (const el of [spinner, icon, ...arcs]) stopMotion(el);
  spinner.style.display = spinning ? "block" : "none";
  if (!spinning) return;
  const forever = Number.POSITIVE_INFINITY;
  if (prefersReducedMotion()) {
    spinner.animate(
      { opacity: [1, 0.4, 1] },
      { duration: 2e3, iterations: forever }
    );
    return;
  }
  spinner.animate(
    { transform: ["rotate(0deg)", "rotate(360deg)"] },
    { duration: SPIN_MS, iterations: forever }
  );
  const swing = {
    duration: SPIN_MS / 2,
    iterations: forever,
    direction: "alternate",
    easing: "ease-in-out"
  };
  arcs.forEach((arc, i) => {
    const angle = i === 0 ? -42 : 42;
    arc.animate({ transform: ["rotate(0deg)", `rotate(${angle}deg)`] }, swing);
  });
  icon.animate(
    { transform: ["rotate(-5deg)", "rotate(5deg)"] },
    { ...swing, duration: SPIN_MS }
  );
}
function playReady() {
  const ring = document.getElementById("rcc-fab-ready");
  const face = document.getElementById("rcc-fab-face");
  if (!ring || !face) return;
  animate(
    ring,
    [
      { opacity: 0, transform: "scale(1)" },
      { opacity: 1, transform: "scale(1)", offset: READY_COVERED },
      { opacity: 1, transform: "scale(1.04)", offset: 0.45 },
      { opacity: 0, transform: "scale(1.3)" }
    ],
    { duration: READY_MS }
  );
  animate(
    face,
    [
      { transform: "scale(1)" },
      { transform: "scale(1.12)", offset: 0.4 },
      { transform: "scale(0.97)", offset: 0.7 },
      { transform: "scale(1)" }
    ],
    { duration: 420, easing: "ease-out" }
  );
}
function setBusy(locale) {
  const busy = locale !== null;
  document.getElementById("rcc-locale-switcher")?.setAttribute("aria-busy", String(busy));
  const buttons = document.querySelectorAll(
    "#rcc-locale-popover button[data-locale]"
  );
  for (const btn of buttons) {
    btn.setAttribute("aria-disabled", String(busy));
  }
  const status = document.getElementById("rcc-switch-status");
  if (status) {
    status.textContent = busy ? `Loading ${languageName(locale)}` : "";
  }
}
function startSwitcherBusy(locale) {
  const ring = document.getElementById("rcc-fab-ready");
  if (ring) stopMotion(ring);
  setBusy(locale);
  setSpinning(true);
}
function endSwitcherBusy(ready) {
  setBusy(null);
  if (!ready || prefersReducedMotion()) {
    setSpinning(false);
    return;
  }
  playReady();
  setTimeout(() => {
    if (!state.switchInProgress) setSpinning(false);
  }, READY_MS * READY_COVERED);
}
function createLiveRegion(id) {
  const region = document.createElement("div");
  region.id = id;
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  return region;
}
function injectSwitcher(locales, onSelect) {
  const fab = document.createElement("div");
  fab.id = "rcc-locale-switcher";
  fab.setAttribute("role", "button");
  fab.tabIndex = 0;
  fab.setAttribute("aria-haspopup", "true");
  fab.setAttribute("aria-expanded", "false");
  fab.setAttribute("aria-label", "Translation locale switcher");
  const savedPos = (() => {
    try {
      const raw = localStorage.getItem(FAB_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();
  if (savedPos) {
    fab.style.top = `${savedPos.top}px`;
    fab.style.left = `${savedPos.left}px`;
  } else {
    fab.style.bottom = "20px";
    fab.style.right = "20px";
  }
  const face = document.createElement("div");
  face.id = "rcc-fab-face";
  fab.appendChild(face);
  const icon = document.createElement("div");
  icon.id = "rcc-fab-icon";
  icon.innerHTML = TRANSLATE_ICON;
  face.appendChild(icon);
  const spinner = document.createElement("div");
  spinner.id = "rcc-fab-spinner";
  spinner.setAttribute("aria-hidden", "true");
  spinner.style.display = "none";
  for (const name of ["rcc-track", "rcc-arc", "rcc-arc"]) {
    const ring = document.createElement("div");
    ring.className = name;
    spinner.appendChild(ring);
  }
  face.appendChild(spinner);
  const ready = document.createElement("div");
  ready.id = "rcc-fab-ready";
  ready.setAttribute("aria-hidden", "true");
  face.appendChild(ready);
  const badge = document.createElement("div");
  badge.id = "rcc-fab-badge";
  badge.setAttribute("aria-hidden", "true");
  badge.style.display = "none";
  face.appendChild(badge);
  const caret = document.createElement("div");
  caret.id = "rcc-fab-caret";
  caret.setAttribute("aria-hidden", "true");
  caret.innerHTML = CHEVRON_DOWN;
  face.appendChild(caret);
  const staleBadge = document.createElement("div");
  staleBadge.id = "rcc-stale-badge";
  staleBadge.setAttribute("aria-hidden", "true");
  staleBadge.style.display = "none";
  face.appendChild(staleBadge);
  const staleStatus = createLiveRegion("rcc-stale-status");
  fab.appendChild(staleStatus);
  const popover = document.createElement("div");
  popover.id = "rcc-locale-popover";
  popover.style.display = "none";
  const pointer = document.createElement("div");
  pointer.id = "rcc-popover-pointer";
  pointer.setAttribute("aria-hidden", "true");
  popover.appendChild(pointer);
  const header = document.createElement("div");
  header.className = "rcc-heading";
  header.textContent = "Locale";
  popover.appendChild(header);
  function makeLocaleButton(label, locale) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "rcc-locale";
    btn.textContent = label;
    btn.dataset.locale = locale ?? "";
    btn.addEventListener("click", () => {
      log(`Locale button clicked: ${label} (locale=${locale})`);
      if (state.switchInProgress) {
        log("Ignoring click \u2014 locale switch already in progress");
        return;
      }
      onSelect(locale);
      closePopover();
    });
    return btn;
  }
  popover.appendChild(makeLocaleButton("Original", null));
  for (const locale of locales) {
    const wrapper = document.createElement("div");
    wrapper.appendChild(makeLocaleButton(locale.toUpperCase(), locale));
    const submenu = document.createElement("button");
    submenu.type = "button";
    submenu.className = "rcc-stale-toggle";
    submenu.dataset.rccStaleSubmenu = locale;
    submenu.setAttribute("aria-expanded", "false");
    submenu.setAttribute(
      "aria-label",
      `Out-of-date translations for ${locale.toUpperCase()}`
    );
    submenu.style.display = "none";
    const chevron = document.createElement("span");
    chevron.className = "rcc-stale-chevron";
    chevron.innerHTML = '<svg aria-hidden="true" width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 1 L5.5 4 L2.5 7"/></svg>';
    const countLabel = document.createElement("span");
    countLabel.className = "rcc-stale-count";
    countLabel.dataset.rccStaleCount = "";
    submenu.appendChild(chevron);
    submenu.appendChild(countLabel);
    submenu.addEventListener("click", () => {
      toggleStalePanel();
    });
    wrapper.appendChild(submenu);
    popover.appendChild(wrapper);
  }
  const stalePanel = document.createElement("div");
  stalePanel.id = "rcc-stale-panel";
  stalePanel.style.display = "none";
  const panelHeader = document.createElement("div");
  panelHeader.className = "rcc-heading";
  panelHeader.dataset.rccPanelCount = "";
  stalePanel.appendChild(panelHeader);
  const panelItems = document.createElement("div");
  panelItems.className = "rcc-stale-items";
  panelItems.dataset.rccStaleItems = "";
  stalePanel.appendChild(panelItems);
  const resolveAllBtn = document.createElement("button");
  resolveAllBtn.type = "button";
  resolveAllBtn.className = "rcc-resolve-all";
  resolveAllBtn.setAttribute("aria-label", "Mark all as reviewed");
  resolveAllBtn.dataset.rccResolveAll = "";
  resolveAllBtn.style.display = "none";
  resolveAllBtn.textContent = "Mark all as reviewed";
  resolveAllBtn.addEventListener("click", () => {
    const stale = tracked.filter((t) => t.stale);
    for (const t of stale) {
      if (state.activeFile) resolveStale(t, state.activeFile);
    }
  });
  stalePanel.appendChild(resolveAllBtn);
  function positionStalePanel() {
    stalePanel.style.visibility = "hidden";
    stalePanel.style.display = "flex";
    const popRect = popover.getBoundingClientRect();
    const panelRect = stalePanel.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 8;
    let left = popRect.left - panelRect.width - gap;
    if (left < 4) left = popRect.right + gap;
    if (left + panelRect.width > vw - 4) left = 4;
    let top = popRect.top;
    if (top + panelRect.height > vh - 4) top = vh - panelRect.height - 4;
    top = Math.max(4, top);
    stalePanel.style.top = `${top}px`;
    stalePanel.style.left = `${left}px`;
    stalePanel.style.visibility = "visible";
  }
  function setStaleToggleState(open) {
    const submenu = document.querySelector(
      `[data-rcc-stale-submenu="${state.currentLocale}"]`
    );
    if (submenu) submenu.setAttribute("aria-expanded", String(open));
  }
  function openStalePanel() {
    flushStaleList();
    positionStalePanel();
    setStaleToggleState(true);
  }
  function closeStalePanel() {
    stalePanel.style.display = "none";
    setStaleToggleState(false);
  }
  function toggleStalePanel() {
    if (stalePanel.style.display !== "none") closeStalePanel();
    else openStalePanel();
  }
  let isDragging = false;
  let hasDragged = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let fabStartX = 0;
  let fabStartY = 0;
  function clampToViewport(x, y) {
    return {
      x: Math.max(0, Math.min(x, window.innerWidth - fab.offsetWidth)),
      y: Math.max(0, Math.min(y, window.innerHeight - fab.offsetHeight))
    };
  }
  function saveFabPosition() {
    const r = fab.getBoundingClientRect();
    localStorage.setItem(
      FAB_STORAGE_KEY,
      JSON.stringify({ top: r.top, left: r.left })
    );
  }
  fab.addEventListener("pointerdown", (e) => {
    isDragging = true;
    hasDragged = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    const r = fab.getBoundingClientRect();
    fabStartX = r.left;
    fabStartY = r.top;
    fab.setPointerCapture(e.pointerId);
  });
  const cancelNativeDrag = (e) => {
    if (isDragging) e.preventDefault();
  };
  document.addEventListener("dragstart", cancelNativeDrag, true);
  fab.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!hasDragged && Math.sqrt(dx * dx + dy * dy) < 5) return;
    hasDragged = true;
    fab.classList.add("rcc-dragging");
    const { x, y } = clampToViewport(fabStartX + dx, fabStartY + dy);
    fab.style.bottom = "auto";
    fab.style.right = "auto";
    fab.style.top = `${y}px`;
    fab.style.left = `${x}px`;
    if (popoverOpen) {
      positionPopover();
      if (stalePanel.style.display !== "none") positionStalePanel();
    }
  });
  fab.addEventListener("pointerup", () => {
    if (!isDragging) return;
    isDragging = false;
    fab.classList.remove("rcc-dragging");
    if (hasDragged) {
      saveFabPosition();
    } else {
      togglePopover();
    }
  });
  fab.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      togglePopover();
    }
  });
  window.addEventListener("resize", () => {
    const r = fab.getBoundingClientRect();
    const { x, y } = clampToViewport(r.left, r.top);
    if (x !== r.left || y !== r.top) {
      fab.style.bottom = "auto";
      fab.style.right = "auto";
      fab.style.top = `${y}px`;
      fab.style.left = `${x}px`;
      saveFabPosition();
    }
    if (popoverOpen) {
      positionPopover();
      if (stalePanel.style.display !== "none") positionStalePanel();
    }
  });
  let popoverOpen = false;
  function positionPopover() {
    popover.style.visibility = "hidden";
    popover.style.display = "flex";
    const fabRect = fab.getBoundingClientRect();
    const popSize = {
      width: popover.offsetWidth,
      height: popover.offsetHeight
    };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 8;
    const above = fabRect.top - gap - popSize.height > 0;
    let top = above ? fabRect.top - gap - popSize.height : fabRect.bottom + gap;
    let left = fabRect.right - popSize.width > 0 ? fabRect.right - popSize.width : fabRect.left;
    top = Math.max(4, Math.min(top, vh - popSize.height - 4));
    left = Math.max(4, Math.min(left, vw - popSize.width - 4));
    popover.style.top = `${top}px`;
    popover.style.left = `${left}px`;
    positionPointer(fabRect, popSize, top, left);
    popover.style.transformOrigin = `${fabRect.left + fabRect.width / 2 - left}px ${fabRect.top + fabRect.height / 2 - top}px`;
    popover.style.visibility = "visible";
  }
  function positionPointer(fabRect, popSize, top, left) {
    const half = pointer.offsetWidth / 2;
    const inset = 14;
    const fabCentreX = fabRect.left + fabRect.width / 2;
    const maxX = Math.max(inset, popSize.width - inset);
    const x = Math.max(inset, Math.min(fabCentreX - left, maxX));
    pointer.style.left = `${x - half}px`;
    const popoverAbove = top + popSize.height / 2 < fabRect.top + fabRect.height / 2;
    if (popoverAbove) {
      pointer.style.top = "auto";
      pointer.style.bottom = `${-half}px`;
    } else {
      pointer.style.bottom = "auto";
      pointer.style.top = `${-half}px`;
    }
  }
  function openPopover() {
    stopMotion(popover);
    popover.style.pointerEvents = "auto";
    positionPopover();
    popoverOpen = true;
    animate(
      popover,
      [
        { opacity: 0, transform: "scale(0.6)" },
        { opacity: 1, transform: "scale(1.03)", offset: 0.7 },
        { opacity: 1, transform: "scale(1)" }
      ],
      { duration: 170, easing: "ease-out" }
    );
    fab.setAttribute("aria-expanded", "true");
    popover.querySelector("button[data-locale]")?.focus();
  }
  function closePopover() {
    if (!popoverOpen) return;
    popoverOpen = false;
    popover.style.pointerEvents = "none";
    const closing = animate(
      popover,
      [
        { opacity: 1, transform: "scale(1)" },
        { opacity: 0, transform: "scale(0.7)" }
      ],
      { duration: 110, easing: "ease-in", fill: "forwards" }
    );
    if (closing) {
      closing.onfinish = () => {
        popover.style.display = "none";
      };
    } else popover.style.display = "none";
    fab.setAttribute("aria-expanded", "false");
    closeStalePanel();
  }
  function togglePopover() {
    if (popoverOpen) closePopover();
    else openPopover();
  }
  document.addEventListener("pointerdown", (e) => {
    if (!popoverOpen) return;
    const target = e.target;
    if (fab.contains(target) || popover.contains(target) || stalePanel.contains(target))
      return;
    closePopover();
  });
  document.addEventListener("keydown", (e) => {
    if (popoverOpen && e.key === "Escape") {
      closePopover();
      fab.focus();
    }
  });
  document.body.appendChild(fab);
  document.body.appendChild(createLiveRegion("rcc-switch-status"));
  document.body.appendChild(popover);
  document.body.appendChild(stalePanel);
  updateButtonStates();
}

// src/injector.ts
var TRANSLATABLE_SELECTOR = "[data-rosey]:not([data-rcc-ignore])";
var originalInputConfigs = /* @__PURE__ */ new Map();
var originalIsSource = /* @__PURE__ */ new Set();
function newTrackedEntry(element, roseyKey) {
  element.toggleAttribute("data-rcc-empty", isEmptySource(element.innerHTML));
  return {
    element,
    roseyKey,
    originalContent: element.innerHTML,
    focused: false,
    stale: false,
    baseOriginal: null,
    localeOriginal: null,
    hasLocaleEntry: false
  };
}
function trackElements(scope) {
  tracked.length = 0;
  const elements = scope.querySelectorAll(TRANSLATABLE_SELECTOR);
  for (const el of elements) {
    const roseyKey = resolveRoseyKey(el);
    if (!roseyKey) continue;
    tracked.push(newTrackedEntry(el, roseyKey));
  }
  log(`Tracked ${tracked.length} translatable elements`);
}
function resolveDisplayValue(data, t) {
  return (data?.value ?? data?.original ?? t.originalContent).trim();
}
function isEmptySource(text) {
  return normalizeSource(text) === "";
}
var CONFIG_TIMEOUT_MS = 200;
async function fetchInputConfig(el) {
  const prop = el.dataset.prop;
  const isEditable = el.dataset.editable === "text" || el.tagName === "EDITABLE-TEXT";
  if (!prop || !isEditable) return null;
  const configPromise = new Promise(
    (resolve) => {
      el.dispatchEvent(
        new CustomEvent("cloudcannon-api", {
          bubbles: true,
          detail: {
            action: "get-input-config",
            source: prop,
            callback: resolve
          }
        })
      );
    }
  );
  const timeout = new Promise(
    (resolve) => setTimeout(() => resolve(null), CONFIG_TIMEOUT_MS)
  );
  return Promise.race([configPromise, timeout]);
}
async function prescanOriginals(container) {
  const elements = container.querySelectorAll(
    TRANSLATABLE_SELECTOR
  );
  for (const el of elements) {
    const roseyKey = resolveRoseyKey(el);
    if (!roseyKey) continue;
    if (el.dataset.editable === "source" || el.tagName === "EDITABLE-SOURCE") {
      originalIsSource.add(roseyKey);
    }
    const config = await fetchInputConfig(el);
    if (config != null) {
      originalInputConfigs.set(roseyKey, config);
    }
  }
  log(
    `Prescan: captured input configs for ${originalInputConfigs.size} of ${elements.length} elements`
  );
}
function teardownEditors() {
  log(
    `teardownEditors: translationContainer=${!!state.translationContainer}, originalContainer=${!!state.originalContainer}, tracked=${tracked.length}`
  );
  setLocaleControlsHidden(null);
  hideOpenToolbars();
  if (state.reconcileObserver) {
    state.reconcileObserver.disconnect();
    state.reconcileObserver = null;
  }
  state.reconcileScheduled = false;
  if (state.activeFile) {
    if (state.activeFileChangeListener) {
      state.activeFile.removeEventListener(
        "change",
        state.activeFileChangeListener
      );
    }
    if (state.activeFileDeleteListener) {
      state.activeFile.removeEventListener(
        "delete",
        state.activeFileDeleteListener
      );
    }
  }
  state.activeDataset = null;
  state.activeFile = null;
  state.activeFileChangeListener = null;
  state.activeFileDeleteListener = null;
  for (const t of tracked) t.editor = void 0;
  tracked.length = 0;
  state.staleCount = 0;
  updateStaleBadge();
  updateStaleList();
  resumeBookshop();
  if (state.translationContainer && state.originalContainer) {
    const cloneInDOM = state.translationContainer.isConnected;
    const originalInDOM = state.originalContainer.isConnected;
    log(
      `teardownEditors: clone connected=${cloneInDOM}, original connected=${originalInDOM} \u2014 swapping`
    );
    state.translationContainer.replaceWith(state.originalContainer);
    log("Restored original container");
    stripCmsBindForRerender(state.originalContainer);
  } else {
    log("teardownEditors: no containers to swap");
  }
  state.translationContainer = null;
  state.originalContainer = null;
}
var DATASET_TIMEOUT_MS = 5e3;
var CHANGE_RESYNC_MS = 200;
async function resolveFile(dataset) {
  const timeout = new Promise(
    (resolve) => setTimeout(() => resolve(null), DATASET_TIMEOUT_MS)
  );
  const result = await Promise.race([dataset.items(), timeout]);
  if (result === null) {
    warn(
      `dataset.items() did not resolve within ${DATASET_TIMEOUT_MS / 1e3}s. This usually means CloudCannon cannot find the file configured in data_config. Check that the path in data_config is correct relative to your source directory.`
    );
    return null;
  }
  if (Array.isArray(result)) return result[0] ?? null;
  return result ?? null;
}
async function switchLocale(locale) {
  if (!state.api) return;
  state.switchGeneration++;
  const myGeneration = state.switchGeneration;
  log(`switchLocale("${locale}") \u2014 generation ${myGeneration}`);
  state.switchInProgress = true;
  if (locale) startSwitcherBusy(locale);
  let ready = false;
  try {
    ready = await switchLocaleInner(locale, myGeneration);
  } finally {
    state.switchInProgress = false;
    if (locale) endSwitcherBusy(ready);
  }
}
async function switchLocaleInner(locale, myGeneration) {
  const cc = state.api;
  if (!cc) return false;
  state.currentLocale = locale;
  updateButtonStates();
  teardownEditors();
  if (!locale) {
    log("Switched to Original");
    return false;
  }
  pauseBookshop();
  const container = document.querySelector("[data-rcc]") ?? document.querySelector("main");
  if (!container) {
    warn("No locale container found");
    return false;
  }
  state.originalContainer = container;
  log(
    `switchLocale: snapshot boundary is <${container.tagName.toLowerCase()}>, ${container.children.length} child element(s)`
  );
  const clone = container.cloneNode(true);
  cleanClone(clone);
  const rtl = isRtlLocale(locale);
  if (rtl) clone.dir = "rtl";
  container.replaceWith(clone);
  state.translationContainer = clone;
  clone.setAttribute("data-rcc-translation-root", "");
  setLocaleControlsHidden(locale);
  log(`Swapped in clean translation container${rtl ? " (dir=rtl)" : ""}`);
  trackElements(clone);
  if (tracked.length === 0) {
    warn(
      `No [data-rosey] elements found in the snapshot boundary. Make sure your translatable elements have data-rosey attributes.`
    );
  }
  const datasetKey = `locales_${locale}`;
  log(`switchLocale: requesting dataset "${datasetKey}"`);
  const dataset = cc.dataset(datasetKey);
  const file = await resolveFile(dataset);
  if (!file) {
    warn(
      `No file found in dataset "${datasetKey}". Check that data_config.${datasetKey} exists in cloudcannon.config.yml and points to a valid locale file.`
    );
    return false;
  }
  log(`switchLocale: resolved file from dataset "${datasetKey}"`);
  state.activeFile = file;
  let setupComplete = false;
  const dataResults = await Promise.all(
    tracked.map((t) => file.data.get({ slug: t.roseyKey }).catch(() => null))
  );
  if (myGeneration !== state.switchGeneration) {
    log(`Generation changed after data fetch, aborting "${locale}" setup`);
    return false;
  }
  const resolvedValues = [];
  for (let i = 0; i < tracked.length; i++) {
    const t = tracked[i];
    const data = dataResults[i];
    t.hasLocaleEntry = data != null;
    t.baseOriginal = data?._base_original ?? null;
    t.localeOriginal = data?.original ?? null;
    const value = resolveDisplayValue(data, t);
    resolvedValues[i] = value;
    t.element.innerHTML = value;
    refreshStale(t, data);
  }
  recountStale();
  const missingKeys = tracked.filter((t) => !t.hasLocaleEntry).map((t) => t.roseyKey);
  log(
    `Data loaded \u2014 ${state.staleCount} stale, ${missingKeys.length} missing of ${tracked.length} elements`
  );
  if (missingKeys.length > 0) {
    log(
      `Missing-entry keys (editable, new entry written on first edit): ${missingKeys.join(", ")}`
    );
  }
  const SIBLING_SYNC_MS = 150;
  const siblingSyncTimers = /* @__PURE__ */ new Map();
  const syncDuplicateSiblings = (source, content) => {
    if (!tracked.some((t) => t !== source && t.roseyKey === source.roseyKey)) {
      return;
    }
    const pending = siblingSyncTimers.get(source.roseyKey);
    if (pending) clearTimeout(pending);
    siblingSyncTimers.set(
      source.roseyKey,
      setTimeout(() => {
        siblingSyncTimers.delete(source.roseyKey);
        if (myGeneration !== state.switchGeneration) return;
        for (const t of tracked) {
          if (t === source || t.roseyKey !== source.roseyKey) continue;
          if (!t.editor || t.focused) continue;
          try {
            t.editor.setContent(content);
            relabelStaleRow(t, content);
          } catch (err) {
            warn(`[${t.roseyKey}] failed to sync duplicate sibling:`, err);
          }
        }
      }, SIBLING_SYNC_MS)
    );
  };
  const earlyEdits = /* @__PURE__ */ new Map();
  const setupEditor = async (t, value) => {
    try {
      const inputConfig = originalInputConfigs.get(t.roseyKey);
      const rccInputConfig = inputConfig ? { ...inputConfig, type: "html" } : { type: "html" };
      const isSource = originalIsSource.has(t.roseyKey);
      const capturedType = inputConfig?.type;
      const isRichText = isSource || capturedType === "html" || capturedType === "markdown";
      const elementType = resolveEditorElementType(t.element, isRichText);
      let applying = true;
      let wasFocused = false;
      t.element.addEventListener("focus", () => {
        t.focused = true;
        wasFocused = true;
      });
      t.element.addEventListener("blur", () => {
        t.focused = false;
      });
      const save = async (content) => {
        if (!t.hasLocaleEntry) {
          if (isEmptySource(t.originalContent)) return;
          log(`[${t.roseyKey}] onChange \u2192 creating new locale entry`);
          t.hasLocaleEntry = true;
          t.baseOriginal = t.originalContent;
          t.localeOriginal = t.originalContent;
          try {
            await file.data.set({
              slug: t.roseyKey,
              value: {
                original: t.originalContent,
                value: content,
                _base_original: t.originalContent
              }
            });
          } catch (err) {
            warn(`[${t.roseyKey}] failed to create locale entry:`, err);
          }
          syncDuplicateSiblings(t, content);
          return;
        }
        log(`[${t.roseyKey}] onChange \u2192 set(".value")`);
        await file.data.set({ slug: `${t.roseyKey}.value`, value: content });
        if (t.stale) {
          resolveStale(t, file);
        }
        syncDuplicateSiblings(t, content);
      };
      const editor = await cc.createTextEditableRegion(
        t.element,
        async (content) => {
          if (myGeneration !== state.switchGeneration) return;
          if (applying || content == null) return;
          if (!setupComplete) {
            if (wasFocused) earlyEdits.set(t, () => save(content));
            return;
          }
          await save(content);
        },
        {
          elementType,
          ...isSource && { editableType: "content" },
          ...rccInputConfig != null && { inputConfig: rccInputConfig }
        }
      );
      t.editor = editor;
      editor.setContent(value);
      applying = false;
      return true;
    } catch (err) {
      warn(`Failed to set up editor for "${t.roseyKey}":`, err);
      return false;
    }
  };
  let editorsCreated = 0;
  for (let i = 0; i < tracked.length; i++) {
    const t = tracked[i];
    if (myGeneration !== state.switchGeneration) {
      log(`Generation changed, aborting "${locale}" editor setup`);
      return false;
    }
    if (isEmptySource(t.originalContent)) continue;
    if (await setupEditor(t, resolvedValues[i])) editorsCreated++;
  }
  log(`Created ${editorsCreated} editors`);
  if (myGeneration !== state.switchGeneration) return false;
  await Promise.resolve();
  setupComplete = true;
  for (const [t, saveEdit] of earlyEdits) {
    saveEdit().catch((err) => {
      warn(`[${t.roseyKey}] failed to save an edit made during setup:`, err);
    });
  }
  earlyEdits.clear();
  log(`Setup complete for "${locale}" (generation ${myGeneration})`);
  const resyncEditors = async (opts) => {
    if (myGeneration !== state.switchGeneration) return;
    const freshFile = await resolveFile(dataset);
    if (!freshFile) return;
    let updated = 0;
    let skipped = 0;
    for (const t of tracked) {
      if (!t.editor) continue;
      if (!opts.force && t.focused) {
        skipped++;
        continue;
      }
      try {
        const data = await freshFile.data.get({ slug: t.roseyKey });
        t.hasLocaleEntry = data != null;
        const display = resolveDisplayValue(data, t);
        t.editor.setContent(display);
        relabelStaleRow(t, display);
        if (opts.force) {
          t.baseOriginal = data?._base_original ?? null;
          t.localeOriginal = data?.original ?? null;
          refreshStale(t, data);
        }
        updated++;
      } catch {
      }
    }
    if (opts.force) recountStale();
    log(
      `${opts.force ? "Delete" : "Change"} event: updated ${updated} editors` + (skipped ? `, skipped ${skipped} (focused)` : "")
    );
  };
  state.activeDataset = dataset;
  state.activeFile = file;
  let changeResyncTimer = null;
  state.activeFileChangeListener = () => {
    if (changeResyncTimer) clearTimeout(changeResyncTimer);
    changeResyncTimer = setTimeout(() => {
      changeResyncTimer = null;
      void resyncEditors({ force: false });
    }, CHANGE_RESYNC_MS);
  };
  state.activeFileDeleteListener = () => void resyncEditors({ force: true });
  file.addEventListener("change", state.activeFileChangeListener);
  file.addEventListener("delete", state.activeFileDeleteListener);
  const reconcileElement = async (el) => {
    if (myGeneration !== state.switchGeneration) return;
    const key = resolveRoseyKey(el);
    if (!key) return;
    let t = tracked.find((x) => x.element === el);
    if (t && t.roseyKey === key && t.editor) return;
    if (!t) {
      t = newTrackedEntry(el, key);
      tracked.push(t);
    } else {
      if (t.roseyKey !== key) {
        log(
          `reconcile: re-key "${t.roseyKey}" \u2192 "${key}"` + (t.editor ? " \u2014 editor exists, not re-wired" : "")
        );
      }
      t.roseyKey = key;
    }
    const data = await file.data.get({ slug: key }).catch(() => null);
    if (myGeneration !== state.switchGeneration) return;
    t.hasLocaleEntry = data != null;
    if (!t.editor && !isEmptySource(t.originalContent)) {
      log(
        `reconcile: wiring editor for "${key}"${data == null ? " (no entry yet \u2014 created on first edit)" : ""}`
      );
      await setupEditor(t, resolveDisplayValue(data, t));
    } else if (t.editor) {
      log(`reconcile: editor already present for "${key}" \u2014 skipped re-wire`);
    }
  };
  const scheduleReconcile = () => {
    if (state.reconcileScheduled) return;
    state.reconcileScheduled = true;
    requestAnimationFrame(() => {
      state.reconcileScheduled = false;
      if (myGeneration !== state.switchGeneration || !state.translationContainer)
        return;
      const els = state.translationContainer.querySelectorAll(
        TRANSLATABLE_SELECTOR
      );
      for (const el of els) void reconcileElement(el);
    });
  };
  if (state.translationContainer) {
    state.reconcileObserver = new MutationObserver(scheduleReconcile);
    state.reconcileObserver.observe(state.translationContainer, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-rosey", "data-rosey-ns", "data-rosey-root"]
    });
  }
  log(`Switched to ${locale}`);
  return true;
}
async function init() {
  const api = window.CloudCannonAPI;
  if (!api) {
    warn("CloudCannonAPI not available");
    return;
  }
  state.api = api.useVersion("v1", true);
  console.log("RCC: loaded");
  const container = document.querySelector("[data-rcc]") ?? document.querySelector("main");
  if (!container) {
    warn(
      "No <main> or [data-rcc] element found, so the locale switcher can't be shown."
    );
    return;
  }
  const allLocales = await discoverLocales();
  if (!allLocales || allLocales.length === 0) return;
  const excludeAttr = container.getAttribute("data-rcc-exclude");
  const excluded = excludeAttr ? new Set(
    excludeAttr.split(",").map((s) => s.trim()).filter(Boolean)
  ) : null;
  const locales = excluded ? allLocales.filter((l) => !excluded.has(l)) : allLocales;
  if (locales.length === 0) return;
  const elementCount = container.querySelectorAll(
    TRANSLATABLE_SELECTOR
  ).length;
  if (elementCount === 0) {
    warn("No translatable elements found (missing data-rosey attributes)");
    return;
  }
  injectStyles();
  injectSwitcher(locales, switchLocale);
  await prescanOriginals(container);
  log(`Ready \u2014 ${locales.length} locales, ${elementCount} elements`);
}
if (window.inEditorMode && window.CloudCannonAPI) {
  init();
} else {
  document.addEventListener("cloudcannon:load", init);
}
