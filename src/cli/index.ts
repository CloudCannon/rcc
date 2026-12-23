import fs from "node:fs";
import path from "node:path";
import { run as init } from "./init";
import { run as installClient } from "./install-client";
import { run as mergeTranslations } from "./merge-translations";
import { run as prepareTranslations } from "./prepare-translations";
import { run as writeLocales } from "./write-locales";

const COMMANDS: Record<string, (argv: string[]) => void | Promise<void>> = {
	"write-locales": writeLocales,
	"prepare-translations": prepareTranslations,
	"merge-translations": mergeTranslations,
	"install-client": installClient,
	init,
};

function printUsage(): void {
	console.log(
		"Usage: rosey-cloudcannon-connector <command> [options]\n\n" +
			"Commands:\n" +
			"  init                  Setup wizard for Rosey + CloudCannon (interactive or headless)\n" +
			"  write-locales         Write/update locale files from Rosey base.json\n" +
			"  prepare-translations  Collect a locale's entries that need translating into a task file\n" +
			"  merge-translations    Merge a filled-in task file into its locale file\n" +
			"  install-client        Copy the browser client into your build output (non-bundled SSGs)\n\n" +
			"Run rosey-cloudcannon-connector <command> --help for command-specific options,\n" +
			"or --version for the installed version.\n",
	);
}

const args = process.argv.slice(2);
const subcommand = args[0];

if (!subcommand || subcommand === "--help" || subcommand === "-h") {
	printUsage();
	process.exit(0);
}

if (subcommand === "--version" || subcommand === "-v") {
	const file = path.join(__dirname, "../../package.json");
	console.log(JSON.parse(fs.readFileSync(file, "utf-8")).version);
	process.exit(0);
}

const handler = COMMANDS[subcommand];
if (!handler) {
	console.error(`Unknown command: ${subcommand}\n`);
	printUsage();
	process.exit(1);
}

Promise.resolve(handler(args.slice(1))).catch((err) => {
	console.error("RCC:", err instanceof Error ? err.message : err);
	process.exit(1);
});
