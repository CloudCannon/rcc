import HIDE_CONTROLS from "./hide-controls.css";
import SWITCHER from "./switcher.css";
import THEME from "./theme.css";

const STYLE_ID = "rcc-styles";

/** Inject the connector's stylesheet once. Idempotent. */
export function injectStyles(): void {
	if (document.getElementById(STYLE_ID)) return;
	const style = document.createElement("style");
	style.id = STYLE_ID;
	style.textContent = [THEME, HIDE_CONTROLS, SWITCHER].join("\n");
	document.head.appendChild(style);
}
