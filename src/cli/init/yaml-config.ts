import path from "node:path";
import {
	type Document,
	isMap,
	isScalar,
	isSeq,
	type Node,
	type Pair,
	parseDocument,
	Scalar,
	stringify,
	type YAMLMap,
} from "yaml";

// Edits are spliced into the original text at the parsed positions. Printing the
// parsed document instead would rewrap long text all through the file.

interface Edit {
	start: number;
	end: number;
	text: string;
}

function applyEdits(raw: string, edits: Edit[]): string {
	let result = raw;
	for (const { start, end, text } of [...edits].sort(
		(a, b) => b.start - a.start,
	)) {
		result = result.slice(0, start) + text + result.slice(end);
	}
	return result;
}

function parseConfig(raw: string): Document {
	const doc = parseDocument(raw);
	if (doc.errors.length > 0) {
		throw new Error(`invalid YAML: ${doc.errors[0].message}`);
	}
	return doc;
}

function findPair(map: unknown, key: string): Pair | undefined {
	if (!isMap(map)) return undefined;
	return map.items.find((pair) => isScalar(pair.key) && pair.key.value === key);
}

function range(node: unknown): [number, number] {
	const [start, end] = (node as Node).range ?? [0, 0];
	return [start, end];
}

/** The start of the line after `position`, or the end of the text. */
function nextLine(raw: string, position: number): number {
	if (raw[position - 1] === "\n") return position;
	const newline = raw.indexOf("\n", position);
	return newline === -1 ? raw.length : newline + 1;
}

function print(value: unknown): string {
	return stringify(value, { lineWidth: 0 }).trimEnd();
}

// ── Remove `source` ─────────────────────────────────────────────────

function prefixPath(
	raw: string,
	value: unknown,
	source: string,
): Edit | undefined {
	if (!isScalar(value)) return undefined;
	const [start, end] = range(value);
	const isBlank = value.value === null && start === end;
	if (typeof value.value !== "string" && !isBlank) return undefined;

	const prefixed = new Scalar(
		value.value ? `${source}/${value.value}` : source,
	);
	if (value.type === "QUOTE_DOUBLE" || value.type === "QUOTE_SINGLE") {
		prefixed.type = value.type;
	}
	const space = isBlank && raw[start - 1] === ":" ? " " : "";
	return { start, end, text: space + print(prefixed) };
}

/** Remove the top-level `source` and prepend it to every path that was relative to it. */
export function removeSourceFromYaml(raw: string, source: string): string {
	const root = parseConfig(raw).contents;
	if (!isMap(root) || root.flow) {
		throw new Error("expected one top-level key per line");
	}

	const values: unknown[] = [];
	const paths = findPair(root, "paths")?.value;
	if (isMap(paths)) values.push(...paths.items.map((pair) => pair.value));
	for (const key of ["collections_config", "data_config"]) {
		const config = findPair(root, key)?.value;
		if (!isMap(config)) continue;
		values.push(
			...config.items.map((pair) => findPair(pair.value, "path")?.value),
		);
	}
	const fileConfig = findPair(root, "file_config")?.value;
	if (isSeq(fileConfig)) {
		values.push(
			...fileConfig.items.map((item) => findPair(item, "glob")?.value),
		);
	}
	const edits = values.flatMap((value) => prefixPath(raw, value, source) ?? []);

	const sourcePair = findPair(root, "source");
	if (sourcePair) {
		const [start] = range(sourcePair.key);
		let end = nextLine(raw, range(sourcePair.value)[1]);
		const blank = /^[ \t]*\r?\n/.exec(raw.slice(end));
		if (blank) end += blank[0].length;
		edits.push({ start, end, text: "" });
	}
	return applyEdits(raw, edits);
}

// ── Add locales to `data_config` ────────────────────────────────────

/** The end of a block map's content, before any comments that follow it. */
function contentEnd(node: unknown): number {
	if ((isMap(node) || isSeq(node)) && !node.flow && node.items.length > 0) {
		const last = node.items[node.items.length - 1];
		if (isSeq(node)) return contentEnd(last);
		const { key, value } = last as Pair;
		return contentEnd(value ?? key);
	}
	return range(node)[1];
}

/** Add a `locales_<code>` entry to `data_config` for each locale without one. */
export function addLocalesToYaml(
	raw: string,
	locales: string[],
	localesDir: string,
): string {
	const doc = parseConfig(raw);
	const root = doc.contents;
	if (root && !isMap(root)) throw new Error("expected top-level keys");

	const pair = findPair(root, "data_config");
	const existing = pair?.value;
	const missing = locales.filter(
		(locale) => !findPair(existing, `locales_${locale}`),
	);
	if (missing.length === 0) return raw;

	const entries = Object.fromEntries(
		missing.map((locale) => [
			`locales_${locale}`,
			{ path: path.posix.join(localesDir, `${locale}.json`) },
		]),
	);
	const eol = raw.includes("\r\n") ? "\r\n" : "\n";
	const block = (indent: number) =>
		stringify({ x: entries }, { lineWidth: 0, indent })
			.replace(/^.*\n/, "")
			.replace(/\n/g, eol);

	const extendInline = (map: YAMLMap, values: object) => {
		for (const [key, value] of Object.entries(values)) {
			map.set(doc.createNode(key), doc.createNode(value, { flow: true }));
		}
		const [start, end] = range(map);
		return applyEdits(raw, [{ start, end, text: print(map) }]);
	};
	const insertLine = (position: number, text: string): Edit => {
		const start = nextLine(raw, position);
		const newline = start > 0 && raw[start - 1] !== "\n" ? eol : "";
		return { start, end: start, text: newline + text };
	};

	if (!pair) {
		if (root?.flow && root.items.length > 0) {
			return extendInline(root, { data_config: entries });
		}
		const [start, end] = root?.flow ? range(root) : [0, 0];
		const body = (raw.slice(0, start) + raw.slice(end)).trimEnd();
		return `${body}${body && eol}data_config:${eol}${block(2)}`;
	}

	if (isMap(existing) && existing.items.length > 0) {
		if (existing.flow) return extendInline(existing, entries);
		const [firstKey] = range(existing.items[0].key);
		const indent = firstKey - (raw.lastIndexOf("\n", firstKey - 1) + 1);
		return applyEdits(raw, [insertLine(contentEnd(existing), block(indent))]);
	}

	const isEmpty =
		!existing ||
		isMap(existing) ||
		(isScalar(existing) && existing.value === null);
	if (!isEmpty || root?.flow) {
		throw new Error("data_config isn't a list of keys");
	}
	const colon = raw.indexOf(":", range(pair.key)[1]) + 1;
	const end = existing ? Math.max(colon, range(existing)[1]) : colon;
	return applyEdits(raw, [
		{ start: colon, end, text: "" },
		insertLine(end, block(2)),
	]);
}
