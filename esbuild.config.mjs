import esbuild from "esbuild";
import { builtinModules } from "node:module";

const prod = process.argv[2] === "production";

// file-type (pulled in by image-js) reaches Node's stream module through eval("require") in a
// stream helper SuperLink never calls. Replace it at build time so the bundle has no eval.
const noEval = {
	name: "no-eval",
	setup(build) {
		build.onLoad({ filter: /[\\/]node_modules[\\/]file-type[\\/]index\.js$/ }, async (args) => {
			const { readFile } = await import("node:fs/promises");
			const src = await readFile(args.path, "utf8");
			const out = src.replace(/eval\(['"]require['"]\)\(['"]stream['"]\)/g, '(() => { throw new Error("file-type streams are not supported"); })()');
			if (out === src) throw new Error("no-eval: pattern not found in file-type");
			return { contents: out, loader: "js" };
		});
	},
};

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
	plugins: [noEval],
});

if (prod) {
	await ctx.rebuild();
	process.exit(0);
} else {
	await ctx.watch();
}
