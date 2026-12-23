import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";

/**
 * Rosey config values, camelCased from Rosey's snake_case keys. Note the
 * terminology mismatch with RCC: Rosey `source` = RCC build dir, Rosey
 * `languages` = RCC locales, Rosey `locales` = the locale-files directory.
 */
export interface RoseyConfig {
	/** SSG build output directory (RCC build dir). */
	source?: string;
	/** Translated-site output directory. */
	dest?: string;
	tag?: string;
	separator?: string;
	defaultLanguage?: string;
	/** Locale codes (RCC "locales"). */
	languages?: string[];
	/** Locale-files directory (Rosey `locales`). */
	localesDir?: string;
	/** Path to base.json (Rosey `base`). */
	baseFile?: string;
}

// Rosey also searches rosey.toml, which would need a TOML parser.
const CONFIG_FILES = ["rosey.yaml", "rosey.yml", "rosey.json"] as const;

function unquote(s: string): string {
	return s.replace(/^(['"])([\s\S]*)\1$/, "$2");
}

function splitList(inner: string): string[] {
	return inner
		.split(",")
		.map((s) => unquote(s.trim()))
		.filter(Boolean);
}

function fromObject(c: Record<string, unknown>): RoseyConfig {
	const text = (key: string) => c[key] as string | undefined;
	return clean({
		source: text("source"),
		dest: text("dest"),
		tag: text("tag"),
		separator: text("separator"),
		defaultLanguage: text("default_language"),
		languages: Array.isArray(c.languages) ? c.languages : undefined,
		localesDir: text("locales"),
		baseFile: text("base"),
	});
}

function fromYaml(raw: string): RoseyConfig {
	// Failsafe reads every scalar as text, so the locale `no` isn't a boolean.
	// It also reads a key with no value as "".
	const config = parse(raw, { schema: "failsafe" }) || {};
	return fromObject(
		Object.fromEntries(Object.entries(config).filter(([, v]) => v !== "")),
	);
}

/** Drop undefined keys so spreads only overlay values that were actually set. */
function clean(c: RoseyConfig): RoseyConfig {
	return Object.fromEntries(
		Object.entries(c).filter(([, v]) => v != null),
	) as RoseyConfig;
}

function readConfigFile(cwd: string): RoseyConfig {
	for (const file of CONFIG_FILES) {
		const full = path.join(cwd, file);
		let raw: string;
		try {
			raw = fs.readFileSync(full, "utf-8");
		} catch {
			continue;
		}
		try {
			return file.endsWith(".json")
				? fromObject(JSON.parse(raw))
				: fromYaml(raw);
		} catch (err) {
			console.warn(
				`RCC: Could not read ${file}, so its settings are ignored.\n${(err as Error).message}`,
			);
			return {};
		}
	}

	// rosey.toml is intentionally unsupported (would need a TOML parser).
	if (fs.existsSync(path.join(cwd, "rosey.toml"))) {
		console.warn(
			"RCC: found rosey.toml, which this tool doesn't read. Use rosey.yml/.yaml/.json, or pass values via flags.",
		);
	}
	return {};
}

/** Env vars, matching Rosey's `ROSEY_<UPPER_SNAKE(key)>` convention. */
function readEnv(env: NodeJS.ProcessEnv): RoseyConfig {
	const langs = env.ROSEY_LANGUAGES?.trim();
	return clean({
		source: env.ROSEY_SOURCE,
		dest: env.ROSEY_DEST,
		tag: env.ROSEY_TAG,
		separator: env.ROSEY_SEPARATOR,
		defaultLanguage: env.ROSEY_DEFAULT_LANGUAGE,
		// Rosey wants `[a, b]`; we also accept a bare comma list for convenience.
		languages: langs ? splitList(langs.replace(/^\[|\]$/g, "")) : undefined,
		localesDir: env.ROSEY_LOCALES,
		baseFile: env.ROSEY_BASE,
	});
}

export interface RoseyPaths {
	/** Parent of the locales directory. Task files go in its `.rcc/`. */
	roseyDir: string;
	localesDir: string;
	baseFile: string;
}

/**
 * An explicit `--rosey-dir` holds both base.json and locales/. Otherwise each path
 * comes from its own config value, with Rosey's defaults.
 */
export function resolveRoseyPaths(
	roseyDir: string | undefined,
	config: RoseyConfig,
): RoseyPaths {
	if (roseyDir) {
		return {
			roseyDir,
			localesDir: path.posix.join(roseyDir, "locales"),
			baseFile: path.posix.join(roseyDir, "base.json"),
		};
	}
	const localesDir = config.localesDir ?? "rosey/locales";
	return {
		roseyDir: path.dirname(localesDir),
		localesDir,
		baseFile: config.baseFile ?? "rosey/base.json",
	};
}

/**
 * Resolve config from file then env (env wins), matching Rosey's precedence.
 * CLI flags sit above this, applied by each caller (`flag ?? resolved.value`).
 */
export function resolveRoseyConfig(
	cwd: string = process.cwd(),
	env: NodeJS.ProcessEnv = process.env,
): RoseyConfig {
	return { ...readConfigFile(cwd), ...readEnv(env) };
}
