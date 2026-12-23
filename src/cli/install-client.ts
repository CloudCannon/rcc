import path from "node:path";
import { parseArgs } from "node:util";
import { installClient } from "../install-client";
import { resolveRoseyConfig } from "../rosey-config";

// Bundled to dist/cli/index.js (CJS), so __dirname is dist/cli. Resolving off
// the running file rather than require.resolve works under both npm's symlinked
// `file:` installs and install-links=true directory copies.
const DEFAULT_CLIENT_PATH = path.join(__dirname, "..", "index.mjs");

const HELP =
	"Usage: rosey-cloudcannon-connector install-client [options]\n\n" +
	"Copies the browser client into your build output at\n" +
	"<build-dir>/_rcc/client.mjs, so non-bundled SSGs (11ty, Hugo, Jekyll)\n" +
	"can load it from a real URL. Run this after your site build.\n\n" +
	"Then import it from your layout:\n" +
	"  <script>\n" +
	"    if (window?.inEditorMode) import('/_rcc/client.mjs');\n" +
	"  </script>\n\n" +
	"Options:\n" +
	"  -b, --build-dir <dir>  Build output dir (default: ROSEY_SOURCE, else config `source`)\n" +
	"  -h, --help             Show this help message\n";

export async function run(argv: string[]): Promise<void> {
	const { values: flags } = parseArgs({
		args: argv,
		options: {
			"build-dir": { type: "string", short: "b" },
			help: { type: "boolean", short: "h" },
			// Alias for --build-dir, for existing postbuilds.
			dest: { type: "string", short: "d" },
		},
	});
	if (flags.help) {
		console.log(HELP);
		return;
	}

	// Same precedence as write-locales: flag > env (ROSEY_SOURCE) > config file.
	const resolvedDest =
		flags["build-dir"] ?? flags.dest ?? resolveRoseyConfig().source;

	if (!resolvedDest) {
		console.error(
			"Error: no build output directory. Pass --build-dir <dir>, set ROSEY_SOURCE, " +
				"or add `source:` to your rosey config. This is where the client " +
				"(_rcc/client.mjs) is written.",
		);
		process.exit(1);
	}

	await installClient({
		clientPath: DEFAULT_CLIENT_PATH,
		dest: resolvedDest,
	});
}
