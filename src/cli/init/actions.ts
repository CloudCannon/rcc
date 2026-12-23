import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { ProjectContext } from "./detect";
import type { WizardAnswers } from "./index";
import { addLocalesToYaml, removeSourceFromYaml } from "./yaml-config";

// ── Install dependencies ────────────────────────────────────────────

export function installDependencies(ctx: ProjectContext): void {
	if (!ctx.hasPackageJson) {
		console.log(
			"\n⚠  No package.json found — skipping dependency installation.",
		);
		console.log(
			"   Install manually: npm install rosey rosey-cloudcannon-connector",
		);
		return;
	}

	const pkgs: string[] = [];
	if (!ctx.roseyInstalled) pkgs.push("rosey");
	if (!ctx.rccInstalled) pkgs.push("rosey-cloudcannon-connector");

	if (pkgs.length === 0) {
		console.log(
			"\n✓  rosey and rosey-cloudcannon-connector already installed.",
		);
		return;
	}

	const installCmd = {
		npm: `npm install ${pkgs.join(" ")}`,
		yarn: `yarn add ${pkgs.join(" ")}`,
		pnpm: `pnpm add ${pkgs.join(" ")}`,
		bun: `bun add ${pkgs.join(" ")}`,
	}[ctx.packageManager];

	console.log(`\nInstalling ${pkgs.join(", ")}...`);
	try {
		execSync(installCmd, { stdio: "inherit" });
		console.log("✓  Dependencies installed.");
	} catch {
		console.error(`\n⚠  Install failed. Run manually: ${installCmd}`);
	}
}

// ── Build scripts ───────────────────────────────────────────────────

/** The `package.json` scripts that run Rosey, in the order `rosey` chains them. */
export function buildRoseyScripts(
	answers: WizardAnswers,
	packageManager: ProjectContext["packageManager"],
): Record<string, string> {
	const {
		buildDir,
		roseyDir,
		localesDir,
		baseFile,
		locales,
		useBuiltinWriteLocales,
		contentAtRoot,
		defaultLanguage,
		bundledFramework,
	} = answers;
	const rootFlag = contentAtRoot ? " --default-language-at-root" : "";

	// `--rosey-dir` can't express a custom layout, so leave that to the Rosey config.
	const isStandardLayout =
		path.posix.join(roseyDir, "locales") === path.posix.normalize(localesDir) &&
		path.posix.join(roseyDir, "base.json") === path.posix.normalize(baseFile);
	const roseyDirFlag = isStandardLayout ? ` --rosey-dir ${roseyDir}` : "";

	const steps: Record<string, string> = {
		"rosey:generate": `rosey generate --source ${buildDir}`,
	};
	if (useBuiltinWriteLocales) {
		steps["rosey:locales"] =
			`rosey-cloudcannon-connector write-locales${roseyDirFlag} --build-dir ${buildDir} --locales ${locales.join(",")}`;
	}
	// Skipped on bundled frameworks, where the file would ship unused. Runs before
	// `rosey:build`, so it lands inside the tree Rosey copies.
	if (!bundledFramework) {
		steps["rosey:client"] =
			`rosey-cloudcannon-connector install-client --build-dir ${buildDir}`;
	}
	// `mv` into an existing directory nests the build inside it.
	steps["rosey:build"] =
		`rm -rf _untranslated_site && mv ${buildDir} _untranslated_site && ` +
		`rosey build --source _untranslated_site --dest ${buildDir} --default-language ${defaultLanguage}${rootFlag} --exclusions "\\.(html?)$"`;

	const chain = Object.keys(steps)
		.map((name) => `${packageManager} run ${name}`)
		.join(" && ");
	return { rosey: chain, ...steps };
}

export function hookRunsRosey(ctx: ProjectContext): boolean {
	return !!ctx.postbuildContent && /\brosey\b/.test(ctx.postbuildContent);
}

function printScripts(scripts: Record<string, string>): void {
	console.log(
		Object.entries(scripts)
			.map(([k, v]) => `     ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
			.join(",\n"),
	);
}

export function previewScripts(
	ctx: ProjectContext,
	answers: WizardAnswers,
): void {
	printScripts(buildRoseyScripts(answers, ctx.packageManager));
}

export function writeBuildScripts(
	ctx: ProjectContext,
	answers: WizardAnswers,
): void {
	const scripts = buildRoseyScripts(answers, ctx.packageManager);
	const runRosey = `${ctx.packageManager} run rosey`;

	// Running both would point Rosey at a site it has already translated.
	if (hookRunsRosey(ctx)) {
		console.log(
			"\n⚠  .cloudcannon/postbuild already runs Rosey, so package.json is unchanged.",
		);
		console.log(
			"   To run it in local builds too, delete the Rosey commands from that file,",
		);
		console.log(
			`   add these scripts, and put \`&& ${runRosey}\` on the end of \`build\`:\n`,
		);
		printScripts(scripts);
		return;
	}

	const pkgPath = path.join(process.cwd(), "package.json");
	let raw: string;
	let pkg: { scripts?: Record<string, string> };
	try {
		raw = fs.readFileSync(pkgPath, "utf-8");
		pkg = JSON.parse(raw);
	} catch {
		console.log(
			`\n⚠  Cannot read package.json. Add these scripts, and run \`${runRosey}\` after your site build:\n`,
		);
		printScripts(scripts);
		return;
	}

	const current = pkg.scripts ?? {};
	const different: Record<string, string> = {};
	for (const [name, command] of Object.entries(scripts)) {
		if (!(name in current)) current[name] = command;
		else if (current[name] !== command) different[name] = command;
	}

	const chained = /\brun rosey(?![\w:-])/.test(current.build ?? "");
	if (current.build && !chained) current.build += ` && ${runRosey}`;
	pkg.scripts = current;

	const indent = raw.match(/^[ \t]+(?=")/m)?.[0] ?? "  ";
	const updated =
		JSON.stringify(pkg, null, indent) + (raw.endsWith("\n") ? "\n" : "");
	if (JSON.stringify(pkg) !== JSON.stringify(JSON.parse(raw))) {
		fs.writeFileSync(pkgPath, updated);
		console.log("✓  Added the Rosey scripts to package.json");
	} else {
		console.log("✓  package.json already has the Rosey scripts.");
	}

	if (!current.build) {
		console.log(
			`\n⚠  No \`build\` script found. Put \`&& ${runRosey}\` on the end of the script that builds your site.`,
		);
	}
	if (Object.keys(different).length > 0) {
		console.log(
			"\n⚠  These scripts already exist, so they are unchanged. For the options you chose they would be:\n",
		);
		printScripts(different);
	}
	if (!answers.useBuiltinWriteLocales) {
		console.log(
			"\n⚠  Add your own locale script to `rosey`, after `rosey:generate`. It should:",
		);
		console.log(`   1. Read ${answers.baseFile} for translation keys`);
		console.log(
			`   2. Create/update locale files at ${path.posix.join(answers.localesDir, "{code}.json")}`,
		);
		console.log(
			`   3. Write a locale manifest object { "locales": [...] } to ${answers.buildDir}/_rcc/locales.json`,
		);
		console.log(
			"   See: https://rosey.cc/docs/write-locales/#using-your-own-script-instead-of-write-locales",
		);
	}
}

// ── Remove `source` key ─────────────────────────────────────────────

function removeSourceFromJson(content: string, source: string): string {
	const config = JSON.parse(content);
	delete config.source;

	if (config.paths) {
		for (const key of Object.keys(config.paths)) {
			const val = config.paths[key];
			if (typeof val === "string") {
				config.paths[key] = val === "" ? source : `${source}/${val}`;
			}
		}
	}

	if (config.collections_config) {
		for (const coll of Object.values(
			config.collections_config as Record<string, Record<string, unknown>>,
		)) {
			if (coll && typeof coll.path === "string") {
				coll.path = `${source}/${coll.path}`;
			}
		}
	}

	if (config.data_config) {
		for (const entry of Object.values(
			config.data_config as Record<string, Record<string, unknown>>,
		)) {
			if (entry && typeof entry.path === "string") {
				entry.path = `${source}/${entry.path}`;
			}
		}
	}

	if (Array.isArray(config.file_config)) {
		for (const entry of config.file_config) {
			if (
				entry &&
				typeof entry === "object" &&
				typeof entry.glob === "string"
			) {
				entry.glob = `${source}/${entry.glob}`;
			}
		}
	}

	return `${JSON.stringify(config, null, 2)}\n`;
}

/**
 * True when the config declares a real `source` subdirectory that must be
 * removed (and its paths rewritten) for locale editing to work. A root source
 * (`.`/`/`) or none needs no rewrite.
 */
export function hasRealSource(
	ctx: ProjectContext,
): ctx is ProjectContext & { ccSource: string } {
	return !!ctx.ccSource && ctx.ccSource !== "." && ctx.ccSource !== "/";
}

export function removeSourceKey(ctx: ProjectContext): void {
	if (!hasRealSource(ctx)) return;
	if (!ctx.ccConfigPath) return;

	const source = ctx.ccSource.replace(/\/+$/, "");
	const raw = fs.readFileSync(ctx.ccConfigPath, "utf-8");
	let updated: string;

	try {
		if (ctx.ccConfigFormat === "json") {
			updated = removeSourceFromJson(raw, source);
		} else if (ctx.ccConfigFormat === "cjs") {
			throw new Error("it's a JavaScript file");
		} else {
			updated = removeSourceFromYaml(raw, source);
		}
	} catch (err) {
		console.log(
			`\n⚠  Cannot remove \`source\` from ${path.basename(ctx.ccConfigPath)}: ${(err as Error).message}`,
		);
		console.log(
			`   Remove \`source: ${ctx.ccSource}\` manually and prepend "${source}/" to all collection, data, and file_config paths.`,
		);
		return;
	}

	fs.writeFileSync(ctx.ccConfigPath, updated);
	console.log(
		`✓  Removed \`source: ${ctx.ccSource}\` and updated paths in ${path.basename(ctx.ccConfigPath)}`,
	);
}

// ── CloudCannon config ──────────────────────────────────────────────

function buildDataConfigJson(answers: WizardAnswers): Record<string, unknown> {
	const obj: Record<string, unknown> = {};
	for (const locale of answers.locales) {
		obj[`locales_${locale}`] = {
			path: path.posix.join(answers.localesDir, `${locale}.json`),
		};
	}
	return obj;
}

function updateJsonConfig(content: string, answers: WizardAnswers): string {
	const config = JSON.parse(content);

	if (!config.data_config) config.data_config = {};
	const newDataEntries = buildDataConfigJson(answers);
	for (const [key, value] of Object.entries(newDataEntries)) {
		if (!(key in config.data_config)) {
			config.data_config[key] = value;
		}
	}

	return `${JSON.stringify(config, null, 2)}\n`;
}

function printManualLocales(answers: WizardAnswers): void {
	console.log("   Add the following to your config manually:\n");
	console.log("   data_config:");
	for (const locale of answers.locales) {
		console.log(`     locales_${locale}:`);
		console.log(
			`       path: ${path.posix.join(answers.localesDir, `${locale}.json`)}`,
		);
	}
}

export function updateCloudCannonConfig(
	ctx: ProjectContext,
	answers: WizardAnswers,
): void {
	if (ctx.ccConfigFormat === "cjs") {
		console.log("\n⚠  Cannot automatically modify cloudcannon.config.cjs.");
		printManualLocales(answers);
		return;
	}

	if (!ctx.ccConfigPath) {
		const newPath = path.join(process.cwd(), "cloudcannon.config.yml");
		fs.writeFileSync(
			newPath,
			addLocalesToYaml("", answers.locales, answers.localesDir),
		);
		console.log("✓  Created cloudcannon.config.yml");
		return;
	}

	const raw = fs.readFileSync(ctx.ccConfigPath, "utf-8");
	let updated: string;

	if (ctx.ccConfigFormat === "json") {
		updated = updateJsonConfig(raw, answers);
	} else {
		try {
			updated = addLocalesToYaml(raw, answers.locales, answers.localesDir);
		} catch (err) {
			console.log(
				`\n⚠  Cannot update ${path.basename(ctx.ccConfigPath)}: ${(err as Error).message}`,
			);
			printManualLocales(answers);
			return;
		}
	}

	if (updated !== raw) {
		fs.writeFileSync(ctx.ccConfigPath, updated);
		console.log(`✓  Updated ${path.basename(ctx.ccConfigPath)}`);
	} else {
		console.log(
			`✓  ${path.basename(ctx.ccConfigPath)} already has the required entries.`,
		);
	}
}

// ── Follow-up instructions ──────────────────────────────────────────

export function printInstructions(
	ctx: ProjectContext,
	answers: WizardAnswers,
): void {
	const { defaultLanguage, roseyDir } = answers;

	console.log("\n────────────────────────────────────────────");
	console.log("  Next steps");
	console.log("────────────────────────────────────────────\n");

	console.log("1. Build command");
	console.log(
		"   In your CloudCannon site settings, check the build command is",
	);
	console.log(
		`   the script that runs Rosey, usually \`${ctx.packageManager} run build\`. An SSG`,
	);
	console.log("   command on its own, such as `astro build`, skips Rosey.\n");
	if (!answers.bundledFramework) {
		console.log(
			`   Also check that \`build\` empties ${answers.buildDir} first (\`rm -rf ${answers.buildDir} && …\`).`,
		);
		console.log(
			"   Otherwise Rosey keeps the translated pages from the last local build.\n",
		);
	}

	console.log("2. Sync paths");
	console.log("   Set the CLOUDCANNON_SYNC_PATHS environment variable in your");
	console.log(
		"   CloudCannon site settings so that files generated during the",
	);
	console.log(
		"   build (base.json + locale files) are synced back to your repo:",
	);
	console.log(`     CLOUDCANNON_SYNC_PATHS=/${roseyDir}/\n`);

	console.log("3. HTML lang attribute");
	console.log(
		`   Ensure your root <html> tag has lang="${defaultLanguage}" set.`,
	);
	console.log("   This tells Rosey the source language of your content.\n");

	console.log("4. Tag translatable content");
	console.log("   Add data-rosey attributes to translatable elements in");
	console.log("   your templates. See: https://rosey.app/docs/\n");

	console.log("5. Import the RCC");
	console.log("   Add this to your root layout to enable visual");
	console.log("   locale editing in CloudCannon:\n");
	console.log("     <script>");
	console.log("       if (window?.inEditorMode) {");
	if (answers.bundledFramework) {
		console.log('         import("rosey-cloudcannon-connector");');
		console.log("       }");
		console.log("     </script>\n");
		console.log(
			`   ${answers.bundledFramework} bundles this, so the bare specifier`,
		);
		console.log("   resolves and no build step is needed for it.");
	} else {
		console.log('         import("/_rcc/client.mjs").catch(console.error);');
		console.log("       }");
		console.log("     </script>\n");
		console.log("   A URL, not a bare specifier: nothing bundles your layout,");
		console.log("   so the browser can't resolve a package name. The");
		console.log("   `rosey:client` script puts the file there.");
	}
	console.log("   See: https://rosey.cc/docs/ssg-setup/\n");
}
