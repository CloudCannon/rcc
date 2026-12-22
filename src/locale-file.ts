import fs from "node:fs";
import type { LocaleEntry } from "./types";

export type LocaleEntries = Record<string, LocaleEntry>;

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
