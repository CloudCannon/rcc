import { parseArgs } from "node:util";
import { resolveRoseyConfig, resolveRoseyPaths } from "../rosey-config";
import { mergeTranslations } from "../translations";

const HELP = `Usage: rosey-cloudcannon-connector merge-translations --locale <code> [options]

Merge a task file from prepare-translations into its locale file, then delete the
task file. Entries with no "value" are left for next time.

Options:
  -l, --locale <code>    Locale to merge (required)
  --rosey-dir <dir>      Directory with base.json and locales/ (default: config \`base\` and \`locales\`, else rosey)
  -i, --input <path>     Task file (default: <rosey-dir>/.rcc/translation-task-<code>.json)
  --dry-run              Print the result without changing any file
  -h, --help             Show this help message
`;

export async function run(argv: string[]): Promise<void> {
	const { values: flags } = parseArgs({
		args: argv,
		options: {
			locale: { type: "string", short: "l" },
			"rosey-dir": { type: "string" },
			input: { type: "string", short: "i" },
			"dry-run": { type: "boolean" },
			help: { type: "boolean", short: "h" },
		},
	});
	if (flags.help) {
		console.log(HELP);
		return;
	}
	if (!flags.locale) throw new Error("--locale is required.");
	const dryRun = flags["dry-run"] ?? false;

	const result = await mergeTranslations({
		...resolveRoseyPaths(flags["rosey-dir"], resolveRoseyConfig()),
		locale: flags.locale,
		input: flags.input,
		dryRun,
	});
	const { merged, kept, blank, skipped, htmlWarnings } = result;

	if (dryRun) {
		console.log(`RCC: Dry run. ${result.localeFile} would change:`);
		for (const { key, value } of merged) {
			console.log(`  ${key}: ${JSON.stringify(value)}`);
		}
	} else if (merged.length > 0) {
		console.log(
			`RCC: Merged ${merged.length} translations into ${result.localeFile} and removed ${result.taskFile}`,
		);
	} else if (blank.length === 0) {
		console.log("RCC: Nothing merged.");
	} else {
		console.log(
			`RCC: Nothing merged. Fill in each "value" in ${result.taskFile} and run this again.`,
		);
	}
	if (blank.length > 0) {
		console.log(`RCC: ${blank.length} had no value and will be offered again.`);
	}
	if (kept.length > 0) {
		console.log(
			`\nRCC: ${kept.length} kept the same as the original. To translate one later, delete its _kept_original:\n` +
				kept.map((key) => `  ${key}`).join("\n"),
		);
	}
	if (skipped.length > 0) {
		console.warn(
			`\nRCC: ${skipped.length} not merged:\n` +
				skipped.map(({ key, reason }) => `  ${key}: ${reason}`).join("\n"),
		);
	}
	if (htmlWarnings.length > 0) {
		console.warn(
			`\nRCC: ${htmlWarnings.length} with HTML that differs from the original. ` +
				`${dryRun ? "They would still be merged" : "They are merged"}, and need no action if the difference is intentional:`,
		);
		for (const { key, original, value, issues } of htmlWarnings) {
			console.warn(
				`\n  ${key}\n${issues.map((issue) => `    ${issue}\n`).join("")}` +
					`    original:    ${original}\n    translation: ${value}`,
			);
		}
	}
}
