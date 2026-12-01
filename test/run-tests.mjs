// Bundles each *.test.ts with a mocked "obsidian" module and runs it with node:test.
import { build } from "esbuild";
import { readdirSync, mkdirSync } from "fs";
import { spawnSync } from "child_process";

const tests = readdirSync("test").filter((f) => f.endsWith(".test.ts"));
mkdirSync("test/.build", { recursive: true });
const outs = [];
for (const t of tests) {
	const out = `test/.build/${t.replace(/\.ts$/, ".mjs")}`;
	await build({
		entryPoints: [`test/${t}`], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "error",
		alias: { obsidian: "./test/obsidian-mock.ts" },
		external: ["sql.js", "fs-extra", "pdf-lib", "@pdf-lib/fontkit"],
		// plugin code uses require("fs") on desktop; give the ESM test bundle a require()
		banner: { js: 'import { createRequire as __cr } from "module"; const require = __cr(import.meta.url);' },
	});
	outs.push(out);
}
const r = spawnSync(process.execPath, ["--test", ...outs], { stdio: "inherit" });
process.exit(r.status ?? 1);
