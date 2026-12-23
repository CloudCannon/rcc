import fs from "node:fs";
import type { LocaleEntry } from "./types";

export type LocaleEntries = Record<string, LocaleEntry>;

/**
 * The name to use for each locale's file. An existing file keeps its case, so
 * `pt-br` finds `pt-BR.json`. A new one is lowercase.
 */
export async function resolveLocaleNames(
	locales: string[],
	localesDir: string,
): Promise<string[]> {
	const files = await fs.promises.readdir(localesDir).catch(() => []);
	const existing = files
		.filter((file) => file.endsWith(".json"))
		.map((file) => file.slice(0, -".json".length));
	const names = locales.map((locale) => {
		if (existing.includes(locale)) return locale;
		const name = locale.toLowerCase();
		return existing.find((other) => other.toLowerCase() === name) ?? name;
	});
	return [...new Set(names)];
}

/** Write a locale file with sorted keys. Every command writes through here, so diffs stay small. */
export async function writeLocaleFile(
	file: string,
	entries: LocaleEntries,
): Promise<void> {
	const sorted = Object.fromEntries(
		Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)),
	);
	await fs.promises.writeFile(file, JSON.stringify(sorted, null, 2));
}
