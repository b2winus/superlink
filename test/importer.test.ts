import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, files } from "obsidian";
import { parseSnbak } from "../src/snbak";
import { Importer } from "../src/importer";
import { DEFAULT_SETTINGS } from "../src/settings";
import { makeSnbak, entry } from "./fixture";

const counts = (r: { created: number; updated: number; added: number }) => ({ created: r.created, updated: r.updated, added: r.added });
const fmt = { format: "callout" as const, calloutType: "quote", calloutFolded: false, customTemplate: "", showPage: true, showDate: true, showCategory: true, formatDate: () => "2026-01-01", pageLabel: "p.", commentLabel: "메모", handwritingLabel: "손글씨 메모", hubHeadingDefault: "Highlights", sourceTag: "supernote" };

async function run(app: unknown, settings: typeof DEFAULT_SETTINGS, snbak: Uint8Array) {
	const backup = parseSnbak(snbak);
	const imp = new Importer(app as never, settings, fmt);
	imp.buildIndex();
	const items = [];
	for (const book of backup.books) {
		const plan = await imp.plan(book);
		items.push({ book, dest: plan.dest, meta: plan.meta });
	}
	return imp.importBooks(items, backup);
}

test("stand-alone SuperLink notes: one per book, re-import only appends new highlights", async () => {
	files.clear();
	const app = makeApp();
	const settings = { ...DEFAULT_SETTINGS, writeTo: "superlink" as const };
	const e1 = entry({ sourcePath: "/s/A.pdf" }), e2 = entry({ sourcePath: "/s/A.pdf" }), e3 = entry({ sourcePath: "/s/B.epub" });
	assert.deepEqual(counts(await run(app, settings, makeSnbak([e1, e2, e3]))), { created: 2, updated: 0, added: 3 });
	assert.ok(files.has("Supernote/Highlights/A.md"));
	assert.deepEqual(counts(await run(app, settings, makeSnbak([e1, e2, e3]))), { created: 0, updated: 0, added: 0 });
	const e4 = entry({ sourcePath: "/s/A.pdf", content: "new one" });
	assert.deepEqual(counts(await run(app, settings, makeSnbak([e1, e2, e3, e4]))), { created: 0, updated: 1, added: 1 });
	const a = files.get("Supernote/Highlights/A.md") as string;
	assert.equal((a.match(/%%sl:/g) ?? []).length, 3);
	assert.match(a, /new one\s*$/);
	assert.match(a, /^highlights: 3$/m);
});

test("Bookdrop note as hub: highlights go into its section; rest of the note untouched", async () => {
	files.clear();
	const app = makeApp();
	const bookdrop = `---\ntitle: "공동체로 산다는 것"\nauthor: ["디트리히 본회퍼"]\nisbn: "9788932473901"\nstatus: "읽는 중"\ntags:\n  - book\n---\n\n# 공동체로 산다는 것\n\n## 인용\n\n> 내가 적은 인용\n\n## 메모\n\n내 메모\n`;
	await app.vault.create("Books/공동체로 산다는 것 - 본회퍼.md", bookdrop);
	const e1 = entry({ sourcePath: "/storage/emulated/0/Document/공동체로 산다는 것.epub", content: "첫 Highlight" });
	const e2 = entry({ sourcePath: "/storage/emulated/0/Document/다른 책.epub", content: "다른 책" });
	const r = await run(app, DEFAULT_SETTINGS, makeSnbak([e1, e2]));
	assert.equal(r.intoBookNotes, 1);
	assert.equal(r.created, 1); // "다른 책" has no book note -> stand-alone SuperLink note
	const hub = files.get("Books/공동체로 산다는 것 - 본회퍼.md") as string;
	assert.match(hub, /## 인용\n\n> 내가 적은 인용\n\n## Highlights\n\n### Supernote\n\n> \[!quote\][^\n]*#supernote %%sl:\w+%%\n> 첫 Highlight\n\n## 메모\n\n내 메모\n$/);
	assert.match(hub, /^superlink_book: "공동체로 산다는 것\.epub"$/m);
	assert.match(hub, /^highlights_supernote: 1$/m);
	assert.match(hub, /^status: "읽는 중"$/m);

	// second import: linked by superlink_book, nothing new
	const again = await run(app, DEFAULT_SETTINGS, makeSnbak([e1, e2]));
	assert.equal(again.added, 0);
	const e3 = entry({ sourcePath: "/storage/emulated/0/Document/공동체로 산다는 것.epub", content: "두 번째" });
	const third = await run(app, DEFAULT_SETTINGS, makeSnbak([e1, e2, e3]));
	assert.equal(third.intoBookNotes, 1);
	const hub2 = files.get("Books/공동체로 산다는 것 - 본회퍼.md") as string;
	assert.match(hub2, /> 첫 Highlight\n\n> \[!quote\][^\n]*%%sl:\w+%%\n> 두 번째\n\n## 메모\n/);
	assert.match(hub2, /^highlights_supernote: 2$/m);
});

test("Bookdrop API: creates a missing book note and marks the book reading", async () => {
	files.clear();
	const app = makeApp() as ReturnType<typeof makeApp> & { plugins?: unknown };
	const marked: string[] = [];
	const asked: unknown[] = [];
	app.plugins = {
		plugins: {
			bookdrop: {
				api: {
					version: 1,
					isBookNote: () => true,
					findBookNote: () => null,
					createBookNote: async (q: { title?: string }) => {
						asked.push(q);
						return app.vault.create(`Books/${q.title}.md`, `---\ntitle: "${q.title}"\ntags:\n  - book\n---\n\n## 인용\n\n## 메모\n`);
					},
					markReading: async (f: { path: string }) => {
						marked.push(f.path);
						return true;
					},
				},
			},
		},
	};
	const backup = parseSnbak(makeSnbak([entry({ sourcePath: "/storage/emulated/0/Document/새 책.epub", content: "새 Highlight" })]));
	const imp = new Importer(app as never, DEFAULT_SETTINGS, fmt);
	imp.buildIndex();
	assert.ok(imp.canCreateBookNotes());
	const book = backup.books[0];
	const plan = await imp.plan(book);
	assert.equal(plan.dest.kind, "superlink");
	const file = await imp.createBookNote(book, plan.meta);
	assert.ok(file);
	assert.equal((asked[0] as { title: string }).title, "새 책");
	const r = await imp.importBooks([{ book, dest: { kind: "hub", file: file as never, how: "manual" }, meta: plan.meta }], backup);
	assert.equal(r.intoBookNotes, 1);
	assert.deepEqual(marked, ["Books/새 책.md"]);
	assert.match(files.get("Books/새 책.md") as string, /## Highlights\n\n### Supernote\n\n> \[!quote\][^\n]*%%sl:\w+%%\n> 새 Highlight\n\n## 메모\n$/);
});

test("without Bookdrop the import works as before", async () => {
	files.clear();
	const imp = new Importer(makeApp() as never, DEFAULT_SETTINGS, fmt);
	assert.equal(imp.canCreateBookNotes(), false);
});
