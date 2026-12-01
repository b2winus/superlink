import esbuild from "esbuild";
import { builtinModules } from "node:module";

const prod = process.argv[2] === "production";

const ctx = await esbuild.context({
	entryPoints: ["src/main.ts"],
	bundle: true,
	external: [
		"obsidian", "electron",
		"@codemirror/*", "@lezer/*",
		"sql.js", "fs-extra", "pdf-lib", "@pdf-lib/fontkit",
		...builtinModules,
		...builtinModules.map((m) => `node:${m}`),
	],
	format: "cjs",
	// Obsidian runs plugins in Electron's renderer, where import() goes through Chromium's loader and
	// cannot load Node built-ins. Treat dynamic import() as unsupported so esbuild turns
	// import("fs") into require("fs"), which works on desktop. (Only called after Platform.isDesktopApp.)
	supported: { "dynamic-import": false },
	target: "es2020",
	logLevel: "info",
	sourcemap: prod ? false : "inline",
	treeShaking: true,
	minify: prod,
	outfile: "main.js",
});

if (prod) {
	await ctx.rebuild();
	process.exit(0);
} else {
	await ctx.watch();
}
