import { parseArgs } from "node:util";
import { resolveRoseyConfig, resolveRoseyPaths } from "../rosey-config";
import { writeLocales } from "../write-locales";

const HELP =
	"Usage: rosey-cloudcannon-connector write-locales [options]\n\n" +
	"Values fall back to ROSEY_* env vars, then a rosey.{yml,yaml,json} config\n" +
	"file (CLI flags > env > config file), matching Rosey.\n\n" +
	"Options:\n" +
	"  --rosey-dir <dir>      Directory with base.json and locales/ (default: config `base` and `locales`, else rosey)\n" +
	"  -l, --locales <codes>  Comma-separated locale codes (default: config `languages`, else auto-detect)\n" +
	"  -b, --build-dir <dir>  Build output dir for the manifest (default: config `source`)\n" +
	"  --keep-unused          Preserve locale keys not in base.json (useful during migration)\n" +
	"  -h, --help             Show this help message\n";

export async function run(argv: string[]): Promise<void> {
	const { values: flags } = parseArgs({
		args: argv,
		options: {
			"rosey-dir": { type: "string" },
			locales: { type: "string", short: "l" },
			"build-dir": { type: "string", short: "b" },
			"keep-unused": { type: "boolean" },
			help: { type: "boolean", short: "h" },
			// Aliases for --rosey-dir and --build-dir, for existing postbuilds.
			source: { type: "string", short: "s" },
			dest: { type: "string", short: "d" },
		},
	});
	if (flags.help) {
		console.log(HELP);
		return;
	}

	// env (ROSEY_*) overlaid on the rosey config file; CLI flags win over both.
	const rosey = resolveRoseyConfig();

	const locales = flags.locales
		?.split(",")
		.map((s) => s.trim().toLowerCase())
		.filter(Boolean);
	const resolvedLocales = locales ?? rosey.languages;
	const resolvedDest = flags["build-dir"] ?? flags.dest ?? rosey.source;

	if (!resolvedDest) {
		console.error(
			"Error: no build output directory. Pass --build-dir <dir>, set ROSEY_SOURCE, " +
				"or add `source:` to your rosey config. This is where the locale manifest " +
				"(_rcc/locales.json) is written.",
		);
		process.exit(1);
	}

	await writeLocales({
		...resolveRoseyPaths(flags["rosey-dir"] ?? flags.source, rosey),
		locales: resolvedLocales,
		dest: resolvedDest,
		keepUnused: flags["keep-unused"],
		separator: rosey.separator,
	});
}
