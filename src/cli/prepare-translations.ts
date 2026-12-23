import { parseArgs } from "node:util";
import { resolveRoseyConfig, resolveRoseyPaths } from "../rosey-config";
import { prepareTranslations } from "../translations";

const HELP = `Usage: rosey-cloudcannon-connector prepare-translations --locale <code> [options]

Collect the entries of a locale file that need translating into a task file.
Fill in each "value" there, then run merge-translations.

Options:
  -l, --locale <code>    Locale to prepare (required)
  --rosey-dir <dir>      Directory with base.json and locales/ (default: config \`base\` and \`locales\`, else rosey)
  -o, --output <path>    Task file (default: <rosey-dir>/.rcc/translation-task-<code>.json)
  -e, --examples <n>     Existing translations to include as tone examples (default: 5)
  -f, --force            Replace a task file that has unmerged translations
  -h, --help             Show this help message
`;

function shorten(text: string, max: number): string {
	return text.length > max ? `${text.slice(0, max)}…` : text;
}

export async function run(argv: string[]): Promise<void> {
	const { values: flags } = parseArgs({
		args: argv,
		options: {
			locale: { type: "string", short: "l" },
			"rosey-dir": { type: "string" },
			output: { type: "string", short: "o" },
			examples: { type: "string", short: "e" },
			force: { type: "boolean", short: "f" },
			help: { type: "boolean", short: "h" },
		},
	});
	if (flags.help) {
		console.log(HELP);
		return;
	}
	if (!flags.locale) throw new Error("--locale is required.");
	const examples = Number(flags.examples ?? 5);
	if (!Number.isInteger(examples) || examples < 0) {
		throw new Error("--examples must be a whole number.");
	}

	const config = resolveRoseyConfig();
	const { task, taskFile, ...result } = await prepareTranslations({
		...resolveRoseyPaths(flags["rosey-dir"], config),
		locale: flags.locale,
		output: flags.output,
		examples,
		separator: config.separator,
		force: flags.force,
	});
	const count = (section: object) => Object.keys(section).length;

	console.log(
		`RCC: ${result.localeFile} — ${result.total} keys\n` +
			`  Untranslated:       ${count(task.untranslated)}\n` +
			`  Out of date:        ${count(task.stale)}\n` +
			`  Reused, to check:   ${count(task.reused)}\n` +
			`  Up to date:         ${result.current}\n` +
			`  Kept as original:   ${result.kept}`,
	);
	if (result.untranslatedFields.length > 0) {
		console.log(
			`\nRCC: ${result.untranslatedFields.length} untranslated as of the last build, with their own translation field. Fill these in on the page's content or data file, not in the task file:`,
		);
		for (const { key, original, pages } of result.untranslatedFields) {
			const more = pages.length > 3 ? ` and ${pages.length - 3} more` : "";
			const where = pages.length
				? ` (${pages.slice(0, 3).join(", ")}${more})`
				: "";
			console.log(`  ${key}: ${JSON.stringify(shorten(original, 80))}${where}`);
		}
	}
	console.log(
		taskFile
			? `\nRCC: Wrote ${taskFile}. Fill in each "value", then run merge-translations --locale ${flags.locale}.`
			: "\nRCC: Nothing to translate in the locale file, so no task file was written.",
	);
}
