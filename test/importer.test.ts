import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, files } from "obsidian";
import { parseSnbak } from "../src/snbak";
import { Importer } from "../src/importer";
import { DEFAULT_SETTINGS } from "../src/settings";
import { makeSnbak, entry } from "./fixture";

const counts = (r: { created: number; updated: number; added: number }) => ({ created: r.created, updated: r.updated, added: r.added });
const fmt = { format: "callout" as const, calloutType: "quote", calloutFolded: false, customTemplate: "", showPage: true, showDate: true, showCategory: true, formatDate: () => "2026-01-01", pageLabel: "p.", commentLabel: "메모", handwritingLabel: "손글씨 메모" };

test("creates one note per book and only appends new highlights on re-import", async () => {
	files.clear();
	const app = makeApp();
	const e1 = entry({ sourcePath: "/s/A.pdf" }), e2 = entry({ sourcePath: "/s/A.pdf" }), e3 = entry({ sourcePath: "/s/B.epub" });
	let backup = parseSnbak(makeSnbak([e1, e2, e3]));
	let imp = new Importer(app, DEFAULT_SETTINGS, fmt);
	imp.buildIndex();
	assert.deepEqual(counts(await imp.importBooks(backup.books, backup)), { created: 2, updated: 0, added: 3 });
	assert.ok(files.has("Supernote/Highlights/A.md"));

	imp = new Importer(app, DEFAULT_SETTINGS, fmt);
	imp.buildIndex();
	assert.deepEqual(counts(await imp.importBooks(backup.books, backup)), { created: 0, updated: 0, added: 0 });

	const e4 = entry({ sourcePath: "/s/A.pdf", content: "new one" });
	backup = parseSnbak(makeSnbak([e1, e2, e3, e4]));
	imp = new Importer(app, DEFAULT_SETTINGS, fmt);
	imp.buildIndex();
	assert.deepEqual(counts(await imp.importBooks(backup.books, backup)), { created: 0, updated: 1, added: 1 });
	const a = files.get("Supernote/Highlights/A.md") as string;
	assert.equal((a.match(/%% superlink:/g) ?? []).length, 3);
	assert.match(a, /new one\s*$/);
	assert.match(a, /^highlights: 3$/m);
});
