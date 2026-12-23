import fs from "node:fs";

/** Throw unless the build output exists. If it doesn't, the command probably ran before the site build. */
export async function assertBuildDir(
	dir: string,
	command: string,
): Promise<void> {
	let stat: fs.Stats;
	try {
		stat = await fs.promises.stat(dir);
	} catch {
		throw new Error(
			`Build output directory "${dir}" does not exist. Run ${command} ` +
				"after your site build, not before.",
		);
	}
	if (!stat.isDirectory()) {
		throw new Error(`Build output directory "${dir}" is not a directory.`);
	}
}
