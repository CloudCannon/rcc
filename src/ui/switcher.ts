import { log } from "../logger";
import { flushStaleList, resolveStale } from "../stale";
import { state, tracked } from "../state";
import { animate, prefersReducedMotion, stopMotion } from "./motion";

// ---------------------------------------------------------------------------
// UI — Collapsible / movable locale FAB + popover
// ---------------------------------------------------------------------------
//
// The look is in switcher.css. Styles set here are the ones that change as it
// runs: whether something is displayed, where it sits, and one-off motion.

const FAB_STORAGE_KEY = "rcc-fab-position";

const CHEVRON_DOWN = [
	'<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="8" height="8" viewBox="0 0 8 8"',
	' fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">',
	'<path d="M1.5 3 L4 5.5 L6.5 3"/>',
	"</svg>",
].join("");

const TRANSLATE_ICON = [
	'<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"',
	' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
	'<path d="M4 5h8"/><path d="M8 5V3"/>',
	'<path d="M4.5 5c1 4 4 8 7.5 10"/><path d="M12 5c-1 3-3 6-7.5 10"/>',
	'<path d="M14.5 19l2.5-6 2.5 6"/><path d="M15.5 17h3"/>',
	"</svg>",
].join("");

function isActiveLocale(btn: HTMLButtonElement): boolean {
	return (btn.dataset.locale ?? null) === (state.currentLocale ?? "");
}

export function updateButtonStates(): void {
	const buttons = document.querySelectorAll<HTMLButtonElement>(
		"#rcc-locale-popover button[data-locale]",
	);
	for (const btn of buttons) {
		const isActive = isActiveLocale(btn);
		// Styled by the CSS, and tells screen readers which locale is active.
		if (isActive) btn.setAttribute("aria-current", "true");
		else btn.removeAttribute("aria-current");
	}

	// Keep the FAB's accessible name in sync with the active locale (the on-FAB
	// badge that shows it visually is aria-hidden).
	const fabEl = document.getElementById("rcc-locale-switcher");
	if (fabEl) {
		const loc = state.currentLocale
			? state.currentLocale.toUpperCase()
			: "Original";
		fabEl.setAttribute("aria-label", `Translation locale switcher — ${loc}`);
	}

	const badge = document.getElementById("rcc-fab-badge");
	if (badge) {
		if (state.currentLocale) {
			const label = state.currentLocale.toUpperCase();
			const changed =
				badge.textContent !== label || badge.style.display === "none";
			badge.textContent = label;
			badge.style.display = "flex";
			if (changed) {
				animate(
					badge,
					[
						{ transform: "scale(0.4)" },
						{ transform: "scale(1.2)", offset: 0.6 },
						{ transform: "scale(1)" },
					],
					{ duration: 260, easing: "ease-out" },
				);
			}
		} else {
			badge.style.display = "none";
		}
	}
}

function languageName(locale: string): string {
	try {
		return (
			new Intl.DisplayNames(["en"], { type: "language" }).of(locale) ?? locale
		);
	} catch {
		// Not a valid language tag.
		return locale.toUpperCase();
	}
}

const SPIN_MS = 1400;
const READY_MS = 600;
// How far through the ready animation its ring is fully opaque.
const READY_COVERED = 0.25;

/** Start or stop the loading ring and the icon's sway. */
function setSpinning(spinning: boolean): void {
	const spinner = document.getElementById("rcc-fab-spinner");
	const icon = document.getElementById("rcc-fab-icon");
	if (!spinner || !icon) return;

	const arcs = spinner.querySelectorAll<HTMLElement>(".rcc-arc");
	for (const el of [spinner, icon, ...arcs]) stopMotion(el);
	spinner.style.display = spinning ? "block" : "none";
	if (!spinning) return;

	const forever = Number.POSITIVE_INFINITY;
	if (prefersReducedMotion()) {
		spinner.animate(
			{ opacity: [1, 0.4, 1] },
			{ duration: 2000, iterations: forever },
		);
		return;
	}

	spinner.animate(
		{ transform: ["rotate(0deg)", "rotate(360deg)"] },
		{ duration: SPIN_MS, iterations: forever },
	);
	// Two overlapping arcs swing apart and back, so the blue part looks like it
	// stretches. They stay under a quarter turn apart, or a gap would show.
	const swing: KeyframeAnimationOptions = {
		duration: SPIN_MS / 2,
		iterations: forever,
		direction: "alternate",
		easing: "ease-in-out",
	};
	arcs.forEach((arc, i) => {
		const angle = i === 0 ? -42 : 42;
		arc.animate({ transform: ["rotate(0deg)", `rotate(${angle}deg)`] }, swing);
	});
	icon.animate(
		{ transform: ["rotate(-5deg)", "rotate(5deg)"] },
		{ ...swing, duration: SPIN_MS },
	);
}

/** The ring fills in, the button bounces, and the ring fades outwards. */
function playReady(): void {
	const ring = document.getElementById("rcc-fab-ready");
	const face = document.getElementById("rcc-fab-face");
	if (!ring || !face) return;
	animate(
		ring,
		[
			{ opacity: 0, transform: "scale(1)" },
			{ opacity: 1, transform: "scale(1)", offset: READY_COVERED },
			{ opacity: 1, transform: "scale(1.04)", offset: 0.45 },
			{ opacity: 0, transform: "scale(1.3)" },
		],
		{ duration: READY_MS },
	);
	animate(
		face,
		[
			{ transform: "scale(1)" },
			{ transform: "scale(1.12)", offset: 0.4 },
			{ transform: "scale(0.97)", offset: 0.7 },
			{ transform: "scale(1)" },
		],
		{ duration: 420, easing: "ease-out" },
	);
}

function setBusy(locale: string | null): void {
	const busy = locale !== null;

	document
		.getElementById("rcc-locale-switcher")
		?.setAttribute("aria-busy", String(busy));

	const buttons = document.querySelectorAll<HTMLButtonElement>(
		"#rcc-locale-popover button[data-locale]",
	);
	for (const btn of buttons) {
		btn.setAttribute("aria-disabled", String(busy));
	}

	const status = document.getElementById("rcc-switch-status");
	if (status) {
		status.textContent = busy ? `Loading ${languageName(locale)}` : "";
	}
}

/** Show the switcher as busy while `locale` loads. */
export function startSwitcherBusy(locale: string): void {
	const ring = document.getElementById("rcc-fab-ready");
	if (ring) stopMotion(ring);
	setBusy(locale);
	setSpinning(true);
}

/** Clear the busy state. `ready` is whether the locale loaded. */
export function endSwitcherBusy(ready: boolean): void {
	setBusy(null);
	if (!ready || prefersReducedMotion()) {
		setSpinning(false);
		return;
	}
	playReady();
	// The spinner keeps turning until the full ring covers it.
	setTimeout(() => {
		if (!state.switchInProgress) setSpinning(false);
	}, READY_MS * READY_COVERED);
}

/** Text only screen readers get, announced when it changes. */
function createLiveRegion(id: string): HTMLDivElement {
	const region = document.createElement("div");
	region.id = id;
	region.setAttribute("role", "status");
	region.setAttribute("aria-live", "polite");
	return region;
}

/**
 * Build and mount the floating locale switcher (FAB + popover + stale panel).
 * `onSelect` is called with the chosen locale (or null for Original) — passed
 * in rather than imported to keep this module free of an injector import cycle.
 */
export function injectSwitcher(
	locales: string[],
	onSelect: (locale: string | null) => void,
): void {
	// --- FAB (floating action button) ------------------------------------

	const fab = document.createElement("div");
	fab.id = "rcc-locale-switcher";
	// Custom control, not a real <button> (it also drags), so wire up the ARIA
	// and keyboard affordances a button would give for free.
	fab.setAttribute("role", "button");
	fab.tabIndex = 0;
	fab.setAttribute("aria-haspopup", "true");
	fab.setAttribute("aria-expanded", "false");
	fab.setAttribute("aria-label", "Translation locale switcher");

	const savedPos = (() => {
		try {
			const raw = localStorage.getItem(FAB_STORAGE_KEY);
			return raw ? (JSON.parse(raw) as { top: number; left: number }) : null;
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

	// Ring around the FAB while a locale loads. Added before the badges, which
	// sit on top of it.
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

	// Badge — shows active locale code on the FAB corner
	const badge = document.createElement("div");
	badge.id = "rcc-fab-badge";
	badge.setAttribute("aria-hidden", "true");
	badge.style.display = "none";
	face.appendChild(badge);

	// Dropdown caret — nothing else on the FAB says it opens a menu. Flips over
	// while the popover is open.
	const caret = document.createElement("div");
	caret.id = "rcc-fab-caret";
	caret.setAttribute("aria-hidden", "true");
	caret.innerHTML = CHEVRON_DOWN;
	face.appendChild(caret);

	// Stale badge — count of out-of-date translations. Bottom-left keeps it clear
	// of the locale badge and the caret.
	const staleBadge = document.createElement("div");
	staleBadge.id = "rcc-stale-badge";
	staleBadge.setAttribute("aria-hidden", "true");
	staleBadge.style.display = "none";
	face.appendChild(staleBadge);

	// Visually-hidden live region so screen readers hear the stale count change
	// (and "all caught up") without opening the panel. stale.ts writes to it.
	const staleStatus = createLiveRegion("rcc-stale-status");
	fab.appendChild(staleStatus);

	// --- Popover ----------------------------------------------------------

	const popover = document.createElement("div");
	popover.id = "rcc-locale-popover";
	popover.style.display = "none";

	// Pointer tying the menu back to the FAB. positionPopover places it once the
	// side is known.
	const pointer = document.createElement("div");
	pointer.id = "rcc-popover-pointer";
	pointer.setAttribute("aria-hidden", "true");
	popover.appendChild(pointer);

	const header = document.createElement("div");
	header.className = "rcc-heading";
	header.textContent = "Locale";
	popover.appendChild(header);

	function makeLocaleButton(
		label: string,
		locale: string | null,
	): HTMLButtonElement {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "rcc-locale";
		btn.textContent = label;
		btn.dataset.locale = locale ?? "";
		btn.addEventListener("click", () => {
			log(`Locale button clicked: ${label} (locale=${locale})`);
			if (state.switchInProgress) {
				log("Ignoring click — locale switch already in progress");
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
			`Out-of-date translations for ${locale.toUpperCase()}`,
		);
		submenu.style.display = "none";

		const chevron = document.createElement("span");
		chevron.className = "rcc-stale-chevron";
		chevron.innerHTML =
			'<svg aria-hidden="true" width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 1 L5.5 4 L2.5 7"/></svg>';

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

	// --- Stale translations panel (separate floating card) ----------------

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

	function setStaleToggleState(open: boolean) {
		const submenu = document.querySelector<HTMLElement>(
			`[data-rcc-stale-submenu="${state.currentLocale}"]`,
		);
		if (submenu) submenu.setAttribute("aria-expanded", String(open));
	}

	function openStalePanel() {
		// Build any rows deferred while the panel was closed before measuring it —
		// positionStalePanel sizes against the panel's own height.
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

	// --- Drag logic -------------------------------------------------------

	let isDragging = false;
	let hasDragged = false;
	let dragStartX = 0;
	let dragStartY = 0;
	let fabStartX = 0;
	let fabStartY = 0;

	function clampToViewport(x: number, y: number) {
		return {
			x: Math.max(0, Math.min(x, window.innerWidth - fab.offsetWidth)),
			y: Math.max(0, Math.min(y, window.innerHeight - fab.offsetHeight)),
		};
	}

	function saveFabPosition() {
		const r = fab.getBoundingClientRect();
		localStorage.setItem(
			FAB_STORAGE_KEY,
			JSON.stringify({ top: r.top, left: r.left }),
		);
	}

	fab.addEventListener("pointerdown", (e: PointerEvent) => {
		isDragging = true;
		hasDragged = false;
		dragStartX = e.clientX;
		dragStartY = e.clientY;
		const r = fab.getBoundingClientRect();
		fabStartX = r.left;
		fabStartY = r.top;
		fab.setPointerCapture(e.pointerId);
	});

	// A quick drag uncovers what's under the FAB, and the browser would start
	// dragging that if it's an image or a link.
	const cancelNativeDrag = (e: DragEvent) => {
		if (isDragging) e.preventDefault();
	};
	document.addEventListener("dragstart", cancelNativeDrag, true);

	fab.addEventListener("pointermove", (e: PointerEvent) => {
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

	// Keyboard: Enter/Space opens the popover (Space would otherwise scroll).
	fab.addEventListener("keydown", (e: KeyboardEvent) => {
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			togglePopover();
		}
	});

	// Re-clamp on viewport resize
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

	// --- Popover positioning & toggling -----------------------------------

	let popoverOpen = false;

	function positionPopover() {
		popover.style.visibility = "hidden";
		popover.style.display = "flex";
		const fabRect = fab.getBoundingClientRect();
		// Unlike getBoundingClientRect, unaffected by the opening animation.
		const popSize = {
			width: popover.offsetWidth,
			height: popover.offsetHeight,
		};
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const gap = 8;

		const above = fabRect.top - gap - popSize.height > 0;
		let top = above ? fabRect.top - gap - popSize.height : fabRect.bottom + gap;

		let left =
			fabRect.right - popSize.width > 0
				? fabRect.right - popSize.width
				: fabRect.left;

		top = Math.max(4, Math.min(top, vh - popSize.height - 4));
		left = Math.max(4, Math.min(left, vw - popSize.width - 4));

		popover.style.top = `${top}px`;
		popover.style.left = `${left}px`;
		positionPointer(fabRect, popSize, top, left);
		// Grow from and shrink into the FAB's centre.
		popover.style.transformOrigin =
			`${fabRect.left + fabRect.width / 2 - left}px ` +
			`${fabRect.top + fabRect.height / 2 - top}px`;
		popover.style.visibility = "visible";
	}

	// Aim the pointer at the FAB's centre, clamped off the card's rounded corners.
	// Which edge it sits on comes from comparing centres, not the placement we
	// asked for — clamping can push the card to the FAB's other side.
	function positionPointer(
		fabRect: DOMRect,
		popSize: { width: number; height: number },
		top: number,
		left: number,
	) {
		const half = pointer.offsetWidth / 2;
		const inset = 14;
		const fabCentreX = fabRect.left + fabRect.width / 2;
		const maxX = Math.max(inset, popSize.width - inset);
		const x = Math.max(inset, Math.min(fabCentreX - left, maxX));
		pointer.style.left = `${x - half}px`;

		const popoverAbove =
			top + popSize.height / 2 < fabRect.top + fabRect.height / 2;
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
				{ opacity: 1, transform: "scale(1)" },
			],
			{ duration: 170, easing: "ease-out" },
		);
		fab.setAttribute("aria-expanded", "true");
		// Move focus into the menu so keyboard users land on the first locale.
		popover.querySelector<HTMLButtonElement>("button[data-locale]")?.focus();
	}

	function closePopover() {
		if (!popoverOpen) return;
		popoverOpen = false;
		popover.style.pointerEvents = "none";
		const closing = animate(
			popover,
			[
				{ opacity: 1, transform: "scale(1)" },
				{ opacity: 0, transform: "scale(0.7)" },
			],
			{ duration: 110, easing: "ease-in", fill: "forwards" },
		);
		// Reopening cancels this animation, so onfinish only runs once closed.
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

	// Close on outside click
	document.addEventListener("pointerdown", (e: PointerEvent) => {
		if (!popoverOpen) return;
		const target = e.target as Node;
		if (
			fab.contains(target) ||
			popover.contains(target) ||
			stalePanel.contains(target)
		)
			return;
		closePopover();
	});

	// Close on Escape, returning focus to the FAB that opened it
	document.addEventListener("keydown", (e: KeyboardEvent) => {
		if (popoverOpen && e.key === "Escape") {
			closePopover();
			fab.focus();
		}
	});

	// --- Mount ------------------------------------------------------------

	document.body.appendChild(fab);
	// Outside the FAB, whose aria-busy would hold the announcement back.
	document.body.appendChild(createLiveRegion("rcc-switch-status"));
	document.body.appendChild(popover);
	document.body.appendChild(stalePanel);
	updateButtonStates();
}
