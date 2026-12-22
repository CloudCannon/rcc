/**
 * Resolve an element's full Rosey key by walking up from the element itself,
 * collecting `data-rosey-ns` segments until a `data-rosey-root` boundary, and
 * joining them with its `data-rosey` value (`root:ns:ns:localKey`).
 *
 * Mirrors Rosey's generator: an empty namespace is a segment, an empty root
 * isn't.
 */
export function resolveRoseyKey(el: Element): string | null {
	const localKey = el.getAttribute("data-rosey");
	if (!localKey) return null;

	const parts: string[] = [];
	let current: Element | null = el;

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
