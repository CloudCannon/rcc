import { defineConfig } from "tsup";

export default defineConfig([
	{
		entry: ["src/index.ts"],
		format: ["cjs", "esm"],
		dts: true,
		target: "es2020",
		splitting: false,
		// Inlines stylesheets as strings, so the client stays a single file.
		loader: { ".css": "text" },
	},
	{
		entry: ["src/write-locales.ts"],
		format: ["cjs", "esm"],
		dts: true,
		target: "node18",
		platform: "node",
		splitting: false,
	},
	{
		// Test-only node entry exposing the pure logic (resolveRoseyConfig,
		// normalizeSource) so test/unit can import it without a DOM shim.
		entry: ["src/internals.ts"],
		format: ["esm"],
		// The bundled yaml package is CommonJS and requires Node built-ins.
		banner: {
			js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
		},
		dts: true,
		target: "node18",
		platform: "node",
		splitting: false,
	},
	{
		entry: ["src/cli/index.ts"],
		outDir: "dist/cli",
		format: ["cjs"],
		dts: false,
		target: "node18",
		platform: "node",
		splitting: false,
		banner: {
			js: "#!/usr/bin/env node",
		},
	},
]);
