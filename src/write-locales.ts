import fs from "node:fs";
import path from "node:path";
import { assertBuildDir } from "./build-dir";
import { CC_CONFIG_FILES } from "./cc-config-files";
import { collectFieldTranslations } from "./field-translations";
import { resolveLocaleNames, writeLocaleFile } from "./locale-file";
import { collapseSerializerNoise } from "./serializer-noise";
import type { LocaleEntry } from "./types";

export interface WriteLocalesOptions {
	roseyDir?: string;
	/** Defaults to `{roseyDir}/locales`. */
	localesDir?: string;
	/** Defaults to `{roseyDir}/base.json`. */
	baseFile?: string;
	locales?: string[];
	/** Build output directory. Writes a locale manifest to {dest}/_rcc/locales.json for runtime locale discovery. */
	dest: string;
	/** When true, keys in the locale file that are not in base.json are preserved instead of deleted. Useful during migration to remap translations before cleanup. */
	keepUnused?: boolean;
	/** Rosey's key separator. Defaults to `:`. */
	separator?: string;
}

interface BaseJsonKey {
	original: string;
	value: string | null;
	pages: Record<string, number>;
	total: number;
}

interface BaseJson {
	version: number;
	keys: Record<string, BaseJsonKey>;
}

/** Treat null/undefined and whitespace-only strings as empty. */
function isEmptyText(s: string | null | undefined): boolean {
	return s == null || s.trim() === "";
}

// Rosey copies source verbatim into base.json, so leading/trailing whitespace and
// XHTML `<br/>` come through and render with a stray gap in the Visual Editor.
// Narrower than the compare keys in ./serializer-noise on purpose — these strings
// render verbatim, so collapsing interior whitespace would corrupt <pre>/<code>.
function normalizeStored(s: string): string {
	return s.replace(/<br\b[^>]*>/gi, "<br>").trim();
}

/**
 * Pull a review anchor written in CloudCannon's serialization onto Rosey's, so
 * `original` and `_base_original` stay comparable as plain strings — equivalent
 * content by definition. Conservative: a difference the DOM-free key can't see
 * (list tightness) is left to the compare-time normalizers.
 */
function healOriginal(entry: LocaleEntry, source: string): boolean {
	const anchor = entry.original;
	if (typeof anchor !== "string" || anchor === source) return false;
	if (collapseSerializerNoise(anchor) !== collapseSerializerNoise(source))
		return false;
	entry.original = source;
	return true;
}

type FieldOutcome = "translated" | "untranslated" | "unmoved" | "pruned";

/**
 * Set a marked key's entry from its content field. An empty field shows the
 * source, except over a translation that didn't come from a field ("unmoved").
 */
function applyField(
	entries: Record<string, LocaleEntry>,
	key: string,
	source: string,
	fieldValue: string | undefined,
): FieldOutcome {
	const entry = entries[key];

	if (fieldValue === undefined) {
		const isTranslated =
			entry &&
			!entry._from_field &&
			!isEmptyText(entry.value) &&
			entry.value !== entry.original &&
			entry.value !== source;
		if (isTranslated) {
			entry._base_original = source;
			healOriginal(entry, source);
			return "unmoved";
		}
		if (isEmptyText(source)) {
			delete entries[key];
			return "pruned";
		}
	}

	entries[key] = {
		...entry,
		original: source,
		value: fieldValue ?? source,
		_base_original: source,
		_from_field: true,
	};
	return fieldValue === undefined ? "untranslated" : "translated";
}

export async function writeLocales(
	options: WriteLocalesOptions,
): Promise<void> {
	const roseyDir = options.roseyDir ?? "rosey";
	const dest = options.dest;
	if (!dest) {
		console.error("RCC: dest is required. Pass the build output directory.");
		process.exit(1);
	}
	await assertBuildDir(dest, "write-locales");
	let locales = options.locales;

	const baseJsonPath = options.baseFile ?? path.join(roseyDir, "base.json");
	const baseJsonRaw = await fs.promises
		.readFile(baseJsonPath, "utf-8")
		.catch(() => {
			console.error(
				`RCC: Could not read ${baseJsonPath}. Run rosey generate first.`,
			);
			process.exit(1);
		});

	const baseJson: BaseJson = JSON.parse(baseJsonRaw);
	const keys = baseJson.keys;

	const fields = await collectFieldTranslations(dest, keys, options.separator);
	const stripMarkers = async () => {
		for (const [file, html] of fields.strippedPages) {
			await fs.promises.writeFile(file, html);
		}
	};

	const localesDir = options.localesDir ?? `${roseyDir}/locales`;
	await fs.promises.mkdir(localesDir, { recursive: true });

	if (!locales || locales.length === 0) {
		const files = await fs.promises.readdir(localesDir);
		locales = files
			.filter((f) => f.endsWith(".json") && !f.endsWith(".urls.json"))
			.map((f) => f.replace(/\.json$/, ""));

		if (locales.length === 0) {
			console.warn(
				"RCC: No locales specified and no existing locale files found. " +
					"Use --locales to specify locale codes.",
			);
			await stripMarkers();
			return;
		}
	} else {
		locales = await resolveLocaleNames(locales, localesDir);
	}

	for (const locale of locales) {
		const localePath = path.join(localesDir, `${locale}.json`);
		let existing: Record<string, LocaleEntry> = {};

		try {
			const raw = await fs.promises.readFile(localePath, "utf-8");
			existing = JSON.parse(raw);
		} catch (err) {
			// Only a missing file starts fresh. Anything else may hold translations.
			if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
				throw new Error(
					`Could not read ${localePath}. Fix it and run this again. The file hasn't been changed.\n${(err as Error).message}`,
				);
			}
		}

		const unusedKeys = Object.keys(existing).filter((key) => !(key in keys));
		if (!options.keepUnused) {
			for (const key of unusedKeys) {
				delete existing[key];
			}
		}

		let addedCount = 0;
		let prunedEmpty = 0;
		let healedCount = 0;
		const fieldCounts: Partial<Record<FieldOutcome, number>> = {};
		const unmovedKeys: string[] = [];
		for (const [key, entry] of Object.entries(keys)) {
			const fieldValues = fields.values.get(key);
			if (fieldValues) {
				const outcome = applyField(
					existing,
					key,
					normalizeStored(entry.original),
					fieldValues[locale.toLowerCase()],
				);
				fieldCounts[outcome] = (fieldCounts[outcome] ?? 0) + 1;
				if (outcome === "unmoved") unmovedKeys.push(key);
				continue;
			}
			if (existing[key]) delete existing[key]._from_field;

			// Empty source ⇒ nothing to translate: don't write an entry. Prune an
			// existing entry only when its value is also empty (a placeholder), so a
			// real translation typed against an empty source is never discarded.
			if (isEmptyText(entry.original)) {
				if (existing[key] && isEmptyText(existing[key].value)) {
					delete existing[key];
					prunedEmpty++;
				}
				continue;
			}
			const normalizedOriginal = normalizeStored(entry.original);
			if (!existing[key]) {
				existing[key] = {
					original: normalizedOriginal,
					value: normalizedOriginal,
					_base_original: normalizedOriginal,
				};
				addedCount++;
			} else {
				// Refresh the RCC-managed source-of-last-build. The translation is
				// never touched.
				existing[key]._base_original = normalizedOriginal;
				if (healOriginal(existing[key], normalizedOriginal)) healedCount++;
			}
		}

		await writeLocaleFile(localePath, existing);
		const removedMsg = options.keepUnused
			? `${unusedKeys.length} unused kept`
			: `${unusedKeys.length} removed`;
		const healedMsg = healedCount > 0 ? `, ${healedCount} healed` : "";
		console.log(
			`RCC: Wrote ${localePath} — ${Object.keys(existing).length} keys (${addedCount} added, ${removedMsg}, ${prunedEmpty} empty pruned${healedMsg})`,
		);
		if (fields.values.size > 0) {
			console.log(
				`RCC: ${locale} content fields — ${fieldCounts.translated ?? 0} translated, ${fieldCounts.untranslated ?? 0} untranslated`,
			);
		}
		if (unmovedKeys.length > 0) {
			console.warn(
				`RCC: ${localePath} has translations for text that has its own translation field, but the field is empty. ` +
					"Move each one into its field:\n" +
					unmovedKeys
						.map((key) => `  ${key}: ${JSON.stringify(existing[key].value)}`)
						.join("\n"),
			);
		}
	}

	await stripMarkers();

	const manifest = { locales };

	const rccDir = path.join(dest, "_rcc");
	await fs.promises.mkdir(rccDir, { recursive: true });
	const manifestPath = path.join(rccDir, "locales.json");
	await fs.promises.writeFile(manifestPath, JSON.stringify(manifest));
	console.log(`RCC: Wrote locale manifest → ${manifestPath}`);

	await validateDataConfig(locales, localesDir);
}

// ---------------------------------------------------------------------------
// CloudCannon config reading
// ---------------------------------------------------------------------------

interface CCConfigResult {
	raw: string;
	path: string;
}

async function readCCConfig(): Promise<CCConfigResult | null> {
	for (const { file } of CC_CONFIG_FILES) {
		try {
			const raw = await fs.promises.readFile(file, "utf-8");
			return { raw, path: file };
		} catch {}
	}
	return null;
}

// ---------------------------------------------------------------------------
// Data config validation
// ---------------------------------------------------------------------------

async function validateDataConfig(
	locales: string[],
	localesDir: string,
): Promise<void> {
	const config = await readCCConfig();
	if (!config) return;

	const missing: string[] = [];
	for (const locale of locales) {
		// Anchored `locales_<code>:` match so `en` doesn't match `locales_en_GB`
		// (and vice-versa), and a bare mention in a comment doesn't count.
		// Keys are quoted in JSON.
		const present = new RegExp(
			`(^|[\\s"'])locales_${locale}["']?\\s*:`,
			"m",
		).test(config.raw);
		if (!present) missing.push(locale);
	}

	if (missing.length > 0) {
		console.warn(
			`RCC: Missing data_config entries in ${config.path}. Add:\n` +
				missing
					.map(
						(l) =>
							`  locales_${l}:\n    path: ${path.posix.join(localesDir, `${l}.json`)}`,
					)
					.join("\n"),
		);
	}
}
