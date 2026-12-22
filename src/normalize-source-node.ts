import { type DefaultTreeAdapterTypes, parseFragment, serialize } from "parse5";
import { compareKey } from "./serializer-noise";

type ParentNode = DefaultTreeAdapterTypes.ParentNode;
type Element = DefaultTreeAdapterTypes.Element;

function descendants(node: ParentNode, tagName: string): Element[] {
	return node.childNodes.flatMap((child) => {
		if (!("tagName" in child)) return [];
		const nested = descendants(child, tagName);
		return child.tagName === tagName ? [child, ...nested] : nested;
	});
}

// Keep in step with unwrapLooseListItems in stale.ts. Both are held to
// test/unit/loose-list-cases.mjs.
function unwrapLooseListItems(s: string): string {
	if (!s.includes("<li")) return s;
	const fragment = parseFragment(s);
	for (const li of descendants(fragment, "li")) {
		const paras = li.childNodes.filter(
			(child): child is Element => "tagName" in child && child.tagName === "p",
		);
		if (paras.length !== 1) continue;
		li.childNodes.splice(
			li.childNodes.indexOf(paras[0]),
			1,
			...paras[0].childNodes,
		);
	}
	return serialize(fragment);
}

/** The CLI's counterpart to normalizeSource in stale.ts, for use without a DOM. */
export function normalizeSourceNode(s: string): string {
	return compareKey(s, unwrapLooseListItems);
}
