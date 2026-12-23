import fs from "node:fs";
import path from "node:path";
import { type LocaleEntries, writeLocaleFile } from "./locale-file";
import { normalizeSourceNode } from "./normalize-source-node";
import type { LocaleEntry } from "./types";
import { validateHtml } from "./validate-html";

interface TranslatedExample {
	key: string;
	original: string;
	value: string;
}

/** `value` is filled in between prepare-translations and merge-translations. */
interface TaskEntry {
	original: string;
	value?: string;
}

interface StaleTaskEntry {
	old_original: string;
	new_original: string;
	old_value: string;
	value?: string;
}

export interface TranslationTask {
	_meta: {
		locale: string;
		source_file: string;
		tone_examples: TranslatedExample[];
	};
	untranslated: Record<string, TaskEntry>;
	stale: Record<string, StaleTaskEntry>;
	reused: Record<string, TaskEntry>;
}

interface LocaleOptions {
	roseyDir: string;
	/** Defaults to `{roseyDir}/locales`. */
	localesDir?: string;
	/** Defaults to `{roseyDir}/base.json`. */
	baseFile?: string;
	locale: string;
}

export interface PrepareOptions extends LocaleOptions {
	/** Task file path. */
	output?: string;
	/** Number of tone examples. */
	examples?: number;
	/** Rosey's key separator. */
	separator?: string;
	/** Replace a task file that has unmerged translations. */
	force?: boolean;
}

export interface PrepareResult {
	localeFile: string;
	/** Null when there is nothing to translate, so no task file is written. */
	taskFile: string | null;
	task: TranslationTask;
	total: number;
	current: number;
	kept: number;
	/** Untranslated entries whose translation belongs in a content field. */
	untranslatedFields: { key: string; original: string; pages: string[] }[];
}

export interface MergeOptions extends LocaleOptions {
	/** Task file path. */
	input?: string;
	dryRun?: boolean;
}

export interface MergeResult {
	localeFile: string;
	taskFile: string;
	merged: TranslatedExample[];
	/** Keys merged with a value the same as the source. */
	kept: string[];
	/** Keys with no `value` in the task file. */
	blank: string[];
	/** Keys that can't be merged, with the reason. */
	skipped: { key: string; reason: string }[];
	htmlWarnings: (TranslatedExample & { issues: string[] })[];
}

function sameSource(a: string, b: string): boolean {
	return a === b || normalizeSourceNode(a) === normalizeSourceNode(b);
}

async function readJson<T>(file: string, hint: string): Promise<T> {
	try {
		return JSON.parse(await fs.promises.readFile(file, "utf-8"));
	} catch (err) {
		const reason = err instanceof Error ? err.message : err;
		throw new Error(`Could not read ${file}. ${hint}\n${reason}`);
	}
}

/** Match the file name without regard to case, so `pt-BR` finds `pt-br.json`. */
async function findLocaleFile(options: LocaleOptions): Promise<string> {
	const dir = options.localesDir ?? path.join(options.roseyDir, "locales");
	const name = `${options.locale}.json`.toLowerCase();
	const files = await fs.promises.readdir(dir).catch(() => []);
	const match = files.find((file) => file.toLowerCase() === name);
	if (!match) {
		throw new Error(
			`No ${name} in ${dir}. Run write-locales with this locale first.`,
		);
	}
	return path.join(dir, match);
}

// Outside locales/, where Rosey and write-locales treat every .json as a locale.
function defaultTaskFile({ roseyDir, locale }: LocaleOptions): string {
	return path.join(
		roseyDir,
		".rcc",
		`translation-task-${locale.toLowerCase()}.json`,
	);
}

async function readPages(baseFile: string): Promise<Record<string, string[]>> {
	try {
		const raw = await fs.promises.readFile(baseFile, "utf-8");
		const keys: Record<string, { pages?: Record<string, number> }> =
			JSON.parse(raw).keys;
		return Object.fromEntries(
			Object.entries(keys).map(([key, { pages }]) => [
				key,
				Object.keys(pages ?? {}),
			]),
		);
	} catch {
		return {}; // The pages are only a hint for finding the field.
	}
}

/** Prefer medium-length text, which shows tone best, from as many key prefixes as possible. */
function pickExamples(
	entries: [string, LocaleEntry][],
	count: number,
	separator: string,
): TranslatedExample[] {
	const candidates = entries
		.map(([key, { original, value }]) => ({
			example: { key, original, value },
			length: original.replace(/<[^>]*>/g, "").trim().length,
		}))
		.filter(({ length }) => length > 3)
		.sort((a, b) => {
			const score = (n: number) => (n >= 10 && n <= 80 ? 1 : 0);
			return (
				score(b.length) - score(a.length) ||
				a.example.key.localeCompare(b.example.key)
			);
		})
		.map(({ example }) => example);

	const prefixes = new Set<string>();
	const diverse: TranslatedExample[] = [];
	const rest: TranslatedExample[] = [];
	for (const example of candidates) {
		const prefix = example.key.split(separator)[0];
		(prefixes.has(prefix) ? rest : diverse).push(example);
		prefixes.add(prefix);
	}
	return [...diverse, ...rest].slice(0, count);
}

/** Stop if replacing the task file would lose translations that are still needed. */
async function checkUnmerged(
	taskFile: string,
	next: TranslationTask,
): Promise<void> {
	if (!fs.existsSync(taskFile)) return;
	const previous = await readJson<Partial<TranslationTask>>(
		taskFile,
		"Fix it and run merge-translations, or pass --force to replace it.",
	);
	const flatten = (task: Partial<TranslationTask>): Record<string, TaskEntry> =>
		Object.assign({}, task.untranslated, task.stale, task.reused);
	const needed = flatten(next);
	// `reused` values are filled in by prepare, so only a changed one counts.
	const unmerged = Object.entries(flatten(previous)).filter(
		([key, { value }]) =>
			key in needed && value?.trim() && value !== needed[key].value,
	);
	if (unmerged.length > 0) {
		throw new Error(
			`${taskFile} has translations that haven't been merged (${unmerged.length}). ` +
				"Run merge-translations first, or pass --force to replace the file.",
		);
	}
}

/** Write a task file holding only the entries that need a translation. */
export async function prepareTranslations(
	options: PrepareOptions,
): Promise<PrepareResult> {
	const { examples = 5, separator = ":" } = options;
	const baseFile = options.baseFile ?? path.join(options.roseyDir, "base.json");
	const localeFile = await findLocaleFile(options);
	const entries = await readJson<LocaleEntries>(
		localeFile,
		"It needs to be a valid JSON locale file.",
	);

	const task: TranslationTask = {
		_meta: {
			locale: path.basename(localeFile, ".json"),
			source_file: localeFile,
			tone_examples: [],
		},
		untranslated: {},
		stale: {},
		reused: {},
	};
	const translated: [string, LocaleEntry][] = [];
	const untranslated: [string, LocaleEntry][] = [];
	const fieldKeys: string[] = [];
	let current = 0;
	let kept = 0;

	for (const [key, entry] of Object.entries(entries)) {
		entry.original ??= "";
		entry.value ??= entry.original;
		const { original, value, _base_original: source } = entry;
		const isOriginal = sameSource(value, original);

		if (entry._from_field && isOriginal) {
			fieldKeys.push(key);
		} else if (source !== undefined && !sameSource(original, source)) {
			task.stale[key] = {
				old_original: original,
				new_original: source,
				old_value: value,
			};
		} else if (isOriginal && entry._kept_original) {
			kept++;
		} else if (isOriginal) {
			untranslated.push([key, entry]);
		} else {
			current++;
			if (value.trim()) translated.push([key, entry]);
		}
	}

	const known = new Map<string, string>();
	for (const [, { original, value }] of translated) {
		if (!known.has(original)) known.set(original, value);
	}
	for (const [key, { original }] of untranslated) {
		const value = known.get(original);
		if (value === undefined) task.untranslated[key] = { original };
		else task.reused[key] = { original, value };
	}
	task._meta.tone_examples = pickExamples(translated, examples, separator);

	let taskFile: string | null = null;
	const hasWork = [task.untranslated, task.stale, task.reused].some(
		(section) => Object.keys(section).length > 0,
	);
	if (hasWork) {
		taskFile = options.output ?? defaultTaskFile(options);
		if (!options.force) await checkUnmerged(taskFile, task);
		await fs.promises.mkdir(path.dirname(taskFile), { recursive: true });
		await fs.promises.writeFile(taskFile, JSON.stringify(task, null, 2));
	}

	const pages = fieldKeys.length > 0 ? await readPages(baseFile) : {};
	return {
		localeFile,
		taskFile,
		task,
		total: Object.keys(entries).length,
		current,
		kept,
		untranslatedFields: fieldKeys.map((key) => ({
			key,
			original: entries[key].original,
			pages: pages[key] ?? [],
		})),
	};
}

/** Merge a filled-in task file into its locale file, then delete the task file. */
export async function mergeTranslations(
	options: MergeOptions,
): Promise<MergeResult> {
	const localeFile = await findLocaleFile(options);
	const taskFile = options.input ?? defaultTaskFile(options);
	const entries = await readJson<LocaleEntries>(
		localeFile,
		"It needs to be a valid JSON locale file.",
	);
	const task = await readJson<Partial<TranslationTask>>(
		taskFile,
		"Run prepare-translations first, and check the file is still valid JSON.",
	);

	const result: MergeResult = {
		localeFile,
		taskFile,
		merged: [],
		kept: [],
		blank: [],
		skipped: [],
		htmlWarnings: [],
	};

	const merge = (key: string, original: string, value: unknown) => {
		const entry = entries[key];
		if (value === undefined || value === null || value === "") {
			result.blank.push(key);
			return;
		}
		if (typeof value !== "string" || typeof original !== "string") {
			result.skipped.push({ key, reason: "its value or original isn't text" });
			return;
		}
		if (!value.trim()) {
			result.blank.push(key);
			return;
		}
		if (!entry) {
			result.skipped.push({ key, reason: "it's no longer in the locale file" });
			return;
		}
		if (entry._from_field) {
			result.skipped.push({ key, reason: "it's translated in its own field" });
			return;
		}

		entry.value = value;
		// The source this was translated from. If a build has moved
		// _base_original on since, the entry stays stale.
		entry.original = original;
		if (sameSource(value, original)) {
			entry._kept_original = true;
			result.kept.push(key);
		} else {
			delete entry._kept_original;
		}
		result.merged.push({ key, original, value });

		const issues = validateHtml(original, value);
		if (issues.length > 0) {
			result.htmlWarnings.push({ key, original, value, issues });
		}
	};

	for (const section of [task.untranslated, task.reused]) {
		for (const [key, { original, value }] of Object.entries(section ?? {})) {
			merge(key, original, value);
		}
	}
	for (const [key, { new_original, value }] of Object.entries(
		task.stale ?? {},
	)) {
		merge(key, new_original, value);
	}

	if (!options.dryRun && result.merged.length > 0) {
		await writeLocaleFile(localeFile, entries);
		await fs.promises.unlink(taskFile);
		if (!options.input) {
			// Fails while another locale's task file is still there.
			await fs.promises.rmdir(path.dirname(taskFile)).catch(() => {});
		}
	}
	return result;
}
