// ---------------------------------------------------------------------------
// Hide CloudCannon on-page editing chrome while a translation locale is active
// ---------------------------------------------------------------------------
//
// The clean clone removes editing only *inside* the container; CC regions
// outside it (nav, footer, other components) stay live and keep showing their
// gizmos and outlines. This hides that chrome via CSS, toggled by two attrs:
// data-rcc-locale-active on <html> and data-rcc-translation-root on the clone.
// Only control gizmos get display:none — editable regions wrap visible
// content, so they only lose their outline.

import { STALE_ACCENT } from "../theme";
import CSS from "./hide-controls.css";

const STYLE_ID = "rcc-hide-controls";

/** Inject the control-hiding stylesheet once. Idempotent. */
export function injectHideControlsStyle(): void {
	if (document.getElementById(STYLE_ID)) return;
	const style = document.createElement("style");
	style.id = STYLE_ID;
	style.textContent = `:root { --rcc-stale-accent: ${STALE_ACCENT}; }\n${CSS}`;
	document.head.appendChild(style);
}

/**
 * Hide any text editor toolbar still showing, so the idle-container CSS applies
 * during a switch. CloudCannon shows it again on the next focus.
 */
export function hideOpenToolbars(): void {
	const visible = "ProseMirror-controls--visible";
	for (const toolbar of document.querySelectorAll(
		`#cms-controls-wrapper > .${visible}`,
	)) {
		toolbar.classList.remove(visible);
	}
}

/** Set the active locale on <html>, which activates the control-hiding CSS; null clears it. */
export function setLocaleControlsHidden(locale: string | null): void {
	const root = document.documentElement;
	if (locale) root.setAttribute("data-rcc-locale-active", locale);
	else root.removeAttribute("data-rcc-locale-active");
}
