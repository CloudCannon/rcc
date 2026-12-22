import fs from "node:fs";
import path from "node:path";
import { type DefaultTreeAdapterTypes, parse } from "parse5";

// Text translated in its own content field reaches the build as a marker on the
// keyed element:
//   data-rosey-value='{"<locale>":"…"}'                   its data-rosey key
//   data-rosey-value-attrs='{"<attr>":{"<locale>":"…"}}'  its data-rosey-attrs-explicit keys

const VALUE = "data-rosey-value";
const VALUE_ATTRS = "data-rosey-value-attrs";

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;

export interface FieldTranslations {
	/** Every marked key, with its non-empty values by lowercased locale code. */
	values: Map<string, Record<string, string>>;
	/** Pages that carry markers, with their HTML once the markers are removed. */
	strippedPages: Map<string, string>;
}

interface Scope {
	/** Rosey's key prefix: the root, then each namespace. */
	prefix: string[];
	/** Inside an element with its own data-rosey. */
	keyed: boolean;
}

async function htmlFiles(dir: string): Promise<string[]> {
	const entries = await fs.promises
		.readdir(dir, { withFileTypes: true })
		.catch((err) => {
			if (err.code === "ENOENT") return [];
			throw err;
		});
	const nested = await Promise.all(
		entries.map(async (entry) => {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) return htmlFiles(full);
			return /\.html?$/.test(entry.name) ? [full] : [];
		}),
	);
	return nested.flat().sort();
}

function parseObject(
	raw: string,
	attr: string,
	where: string,
): Record<string, unknown> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		// Reported below with the page and element.
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new Error(`${where}: ${attr} must be a JSON object, got ${raw}`);
	}
	return parsed as Record<string, unknown>;
}

/**
 * Read the field translations in the built pages. Throws on a marker that can't
 * be matched to a key in base.json. Writes nothing.
 */
export async function collectFieldTranslations(
	dest: string,
	baseKeys: Record<string, unknown>,
	separator = ":",
): Promise<FieldTranslations> {
	const values: FieldTranslations["values"] = new Map();
	const strippedPages: FieldTranslations["strippedPages"] = new Map();
	const conflicts = new Set<string>();

	function add(key: string, byLocale: Record<string, unknown>, where: string) {
		if (!(key in baseKeys)) {
			throw new Error(`${where}: key "${key}" is not in base.json`);
		}
		const existing = values.get(key) ?? {};
		for (const [code, value] of Object.entries(byLocale)) {
			if (typeof value !== "string" || !value.trim()) continue;
			const locale = code.toLowerCase();
			if (existing[locale] !== undefined && existing[locale] !== value) {
				conflicts.add(`${locale}: ${key}`);
			}
			existing[locale] = value;
		}
		values.set(key, existing);
	}

	function readElement(el: Element, scope: Scope, file: string): Scope {
		const attrs = new Map(el.attrs.map((a) => [a.name, a.value]));
		const where = `${file}: <${el.tagName}>`;
		const root = attrs.get("data-rosey-root");
		const ns = attrs.get("data-rosey-ns");
		const key = attrs.get("data-rosey");
		const value = attrs.get(VALUE);
		const valueAttrs = attrs.get(VALUE_ATTRS);

		// Same rules as resolveRoseyKey: an empty namespace is a segment, an
		// empty root isn't.
		let prefix = scope.prefix;
		if (root !== undefined) prefix = root ? [root] : [];
		if (ns !== undefined) prefix = [...prefix, ns];
		const resolve = (localKey: string) => [...prefix, localKey].join(separator);

		// The outer key's source in base.json already contains this marker.
		if (scope.keyed && (value || valueAttrs)) {
			throw new Error(
				`${where}: ${value ? VALUE : VALUE_ATTRS} inside an element with its own data-rosey`,
			);
		}
		if (value) {
			if (!key) {
				throw new Error(`${where}: ${VALUE} without a named data-rosey key`);
			}
			add(resolve(key), parseObject(value, VALUE, where), where);
		}
		if (valueAttrs) {
			const explicit = parseObject(
				attrs.get("data-rosey-attrs-explicit") || "{}",
				"data-rosey-attrs-explicit",
				where,
			);
			for (const [attr, byLocale] of Object.entries(
				parseObject(valueAttrs, VALUE_ATTRS, where),
			)) {
				const attrKey = explicit[attr];
				if (typeof attrKey !== "string" || !attrKey) {
					throw new Error(
						`${where}: no data-rosey-attrs-explicit key for "${attr}"`,
					);
				}
				if (!byLocale || typeof byLocale !== "object") {
					throw new Error(
						`${where}: ${VALUE_ATTRS} needs an object of locales for "${attr}"`,
					);
				}
				add(resolve(attrKey), byLocale as Record<string, unknown>, where);
			}
		}
		return { prefix, keyed: scope.keyed || key !== undefined };
	}

	for (const file of await htmlFiles(dest)) {
		const html = await fs.promises.readFile(file, "utf-8");
		if (!html.includes(VALUE)) continue;

		// Start offset → end offset. The parser can repeat an element when it
		// repairs bad nesting, so the same marker may come up twice.
		const markers = new Map<number, number>();

		const walk = (node: Node, scope: Scope) => {
			let inner = scope;
			if ("tagName" in node) {
				inner = readElement(node, scope, file);
				for (const name of [VALUE, VALUE_ATTRS]) {
					const at = node.sourceCodeLocation?.attrs?.[name];
					if (at) markers.set(at.startOffset, at.endOffset);
				}
			}
			// Rosey generates keys inside <template> too.
			if ("content" in node) walk(node.content, inner);
			if ("childNodes" in node) {
				for (const child of node.childNodes) walk(child, inner);
			}
		};
		walk(parse(html, { sourceCodeLocationInfo: true }), {
			prefix: [],
			keyed: false,
		});
		if (markers.size === 0) continue;

		let stripped = "";
		let from = 0;
		for (const [start, end] of [...markers].sort(([a], [b]) => a - b)) {
			stripped += html.slice(from, start).trimEnd();
			from = end;
		}
		strippedPages.set(file, stripped + html.slice(from));
	}

	if (conflicts.size > 0) {
		console.warn(
			"RCC: These keys have different field translations on different elements. The last one is used:\n" +
				[...conflicts].map((c) => `  ${c}`).join("\n"),
		);
	}
	return { values, strippedPages };
}
