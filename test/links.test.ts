import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeBase64Utf8, extractLinks, matchByDevicePath, pageForId, deviceTail } from "../src/links";

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

test("decodes Korean device paths", () => {
	assert.equal(decodeBase64Utf8(b64("/storage/emulated/0/Note/설교/창세기 22장.note")), "/storage/emulated/0/Note/설교/창세기 22장.note");
	assert.equal(decodeBase64Utf8("%%%"), "");
});

test("extracts links with page, rect and target kind", () => {
	const links = extractLinks({
		pageWidth: 1404,
		pageHeight: 1872,
		header: { FILE_ID: "F-SELF" },
		links: {
			"00021253011801320743": [{ LINKRECT: "118,1253,743,132", LINKFILE: b64("/storage/emulated/0/Note/A.note"), LINKFILEID: "F-SELF", PAGEID: "P5" }],
			"00010100010000500300": [{ LINKRECT: "100,100,300,50", LINKFILE: b64("/storage/emulated/0/Note/설교/B.note"), LINKFILEID: "F-B", PAGEID: "none" }],
			"00030100010000500300": [{ LINKRECT: "10,20,30,40", LINKFILE: b64("https://bible.com/ko") }],
			"00040100010000500300": [{ LINKRECT: "10,20,30,40", LINKFILE: b64("/storage/emulated/0/Document/책.pdf") }],
			"00050100010000500300": [{ LINKRECT: "0,0,0,0", LINKFILE: b64("/x.note") }],
		},
	});
	assert.equal(links.length, 4);
	const [p2] = links.filter((l) => l.page === 2);
	assert.deepEqual(p2.rect, [118, 1253, 743, 132]);
	assert.equal(p2.target.kind, "note");
	assert.equal(p2.target.kind === "note" && p2.target.sameNote, true);
	const p1 = links.find((l) => l.page === 1)!;
	assert.ok(p1.target.kind === "note" && !p1.target.sameNote && p1.target.pageId === null);
	assert.equal(p1.label, "B");
	assert.equal(links.find((l) => l.page === 3)!.target.kind, "url");
	assert.equal(links.find((l) => l.page === 4)!.target.kind, "file");
});

test("matches device paths to local files by the longest path suffix", () => {
	const dev = "/storage/emulated/0/Note/설교/창세기/메모.note";
	assert.equal(deviceTail(dev), "설교/창세기/메모.note");
	const c = [
		{ path: "/Users/p/Supernote/Note/기타/메모.note" },
		{ path: "/Users/p/Supernote/Note/설교/창세기/메모.note".normalize("NFD") },
		{ path: "Supernote/다른.note" },
	];
	assert.equal(matchByDevicePath(dev, c), c[1]);
	assert.equal(matchByDevicePath("/storage/emulated/0/Note/없음.note", c), null);
	assert.equal(matchByDevicePath("/storage/emulated/0/Note/X/메모.note", [c[0]]), c[0]);
});

test("finds a page by PAGEID", () => {
	assert.equal(pageForId([{ PAGEID: "a" }, { PAGEID: "b" }], "b"), 2);
	assert.equal(pageForId([{ PAGEID: "a" }], "z"), null);
	assert.equal(pageForId([{ PAGEID: "a" }], null), null);
});
