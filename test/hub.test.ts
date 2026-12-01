import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { appendToSection, candidateFrom, findHub } from "../src/hub";
import { normalizeIsbn, readEpubMeta, titleKey, isbnFromFileName } from "../src/bookMeta";

test("ISBN normalization", () => {
	assert.equal(normalizeIsbn("89-7282-123-X"), "9788972821236");
	assert.equal(normalizeIsbn("urn:isbn:978-1-4412-4643-1"), "9781441246431");
	assert.equal(normalizeIsbn(9788932473901), "9788932473901");
	assert.equal(normalizeIsbn("abc"), "");
	assert.equal(isbnFromFileName("Rediscovering (Dayton)9781441246431_English (Z-Library).epub"), "9781441246431");
});

test("title keys ignore spacing, punctuation and subtitles", () => {
	assert.equal(titleKey("공동체로 산다는 것"), titleKey("공동체로산다는것"));
	assert.equal(titleKey("The Gospel of John: A Theological Commentary"), titleKey("The Gospel of John"));
});

test("reads Calibre uuid, ISBN, title and authors from an EPUB", () => {
	const opf = `<?xml version="1.0"?><package><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
	<dc:title>하나님의 임재 연습</dc:title><dc:creator opf:role="aut">로렌스 형제</dc:creator>
	<dc:identifier opf:scheme="calibre" id="calibre_id">1b3c0f7e-1111-2222-3333-444455556666</dc:identifier>
	<dc:identifier id="uuid_id" opf:scheme="uuid">1b3c0f7e-1111-2222-3333-444455556666</dc:identifier>
	<dc:identifier opf:scheme="ISBN">978-89-04-12345-6</dc:identifier></metadata></package>`;
	const epub = zipSync({
		mimetype: strToU8("application/epub+zip"),
		"META-INF/container.xml": strToU8(`<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`),
		"OEBPS/content.opf": strToU8(opf),
	});
	assert.deepEqual(readEpubMeta(epub), {
		title: "하나님의 임재 연습",
		authors: ["로렌스 형제"],
		isbn: "9788904123456",
		calibreUuid: "1b3c0f7e-1111-2222-3333-444455556666",
	});
	assert.equal(readEpubMeta(new Uint8Array([1, 2, 3])), null);
});

const bd = (path: string, fm: Record<string, unknown>) => candidateFrom(path, path, fm)!;

test("finds the Bookdrop note: linked > calibre > isbn > exact title; partial titles only suggested", () => {
	const notes = [
		bd("Books/하나님의 임재 연습.md", { title: "하나님의 임재 연습", isbn: "9788904123456", tags: ["book"] }),
		bd("Books/공동체로 산다는 것.md", { title: "공동체로 산다는 것", isbn: "", tags: ["book"] }),
		bd("Books/소예언서.md", { title: "소예언서, 어떻게 읽을 것인가", tags: ["book"] }),
		bd("Supernote/Highlights/공동체로 산다는 것.md", { title: "공동체로 산다는 것", superlink_book: "공동체로 산다는 것.epub", source_file: "x" }),
		bd("Calibre/John.md", { title: "John", source: "calibre", calibre_uuid: "AAAA-1", tags: ["book"] }),
	];
	const meta = { title: "", authors: [], isbn: "", calibreUuid: "" };
	assert.equal(findHub("k", "x", { ...meta, calibreUuid: "aaaa-1" }, "", notes).match?.how, "calibre");
	assert.equal(findHub("k", "x", { ...meta, isbn: "9788904123456" }, "", notes).match?.candidate.path, "Books/하나님의 임재 연습.md");
	const byTitle = findHub("공동체로 산다는 것.epub", "공동체로 산다는 것", null, "", notes);
	assert.equal(byTitle.match?.how, "title");
	assert.equal(byTitle.match?.candidate.path, "Books/공동체로 산다는 것.md"); // never the SuperLink note
	const partial = findHub("k", "소예언서 어떻게 읽을 것인가 3", null, "", notes);
	assert.equal(partial.match, null);
	assert.deepEqual(partial.suggestions.map((s) => s.path), ["Books/소예언서.md"]);
	const linked = [{ ...notes[2], superlinkKey: "k2" }];
	assert.equal(findHub("k2", "zzz", null, "", linked).match?.how, "linked");
});

test("appends inside the SuperLink section only", () => {
	const note = "---\ntitle: A\n---\n# A\n\n## 인용\n\n> q\n\n## Supernote 하일라이트\n\n%% superlink:1 %%\n> old\n\n## 메모\n\n내 메모\n";
	const out = appendToSection(note, "Supernote 하일라이트", "%% superlink:2 %%\n> new");
	assert.equal(out, "---\ntitle: A\n---\n# A\n\n## 인용\n\n> q\n\n## Supernote 하일라이트\n\n%% superlink:1 %%\n> old\n\n%% superlink:2 %%\n> new\n\n## 메모\n\n내 메모\n");
	const created = appendToSection("# A\n\n## 메모\n\nx\n", "Supernote 하일라이트", "> h");
	// a new section goes above Bookdrop's memo section (same place ExCalibre uses)
	assert.equal(created, "# A\n\n## Supernote 하일라이트\n\n> h\n\n## 메모\n\nx\n");
	const english = appendToSection("# A\n\n## Quotes\n\n## Notes\n", "Supernote Highlights", "> h");
	assert.equal(english, "# A\n\n## Quotes\n\n## Supernote Highlights\n\n> h\n\n## Notes\n");
	assert.equal(appendToSection("# A\n", "Supernote Highlights", "> h"), "# A\n\n## Supernote Highlights\n\n> h\n");
	const fenced = appendToSection("```\n## Supernote 하일라이트\n```\n", "Supernote 하일라이트", "> h");
	assert.match(fenced, /```\n\n## Supernote 하일라이트\n\n> h\n$/);
});

test("keeps writing into a section created under an older heading", () => {
	const note = "# A\n\n## Supernote 하일라이트\n\n> old\n\n## 메모\n";
	const out = appendToSection(note, "Supernote Highlights", "> new", ["Supernote 하일라이트"]);
	assert.equal(out, "# A\n\n## Supernote 하일라이트\n\n> old\n\n> new\n\n## 메모\n");
});
