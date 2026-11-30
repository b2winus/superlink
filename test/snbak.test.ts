import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSnbak, cleanTitle } from "../src/snbak";
import { makeSnbak, entry } from "./fixture";

test("groups the same book across folders and Unicode normalization", () => {
	const nfd = "/storage/A/Old/공동체로 산다는 것.epub".normalize("NFD");
	const nfc = "/storage/A/New/공동체로 산다는 것.epub".normalize("NFC");
	const b = parseSnbak(makeSnbak([entry({ sourcePath: nfd }), entry({ sourcePath: nfc })]));
	assert.equal(b.books.length, 1);
	assert.equal(b.books[0].title, "공동체로 산다는 것");
	assert.equal(b.books[0].extension, "epub");
	assert.equal(b.books[0].highlights.length, 2);
});

test("merges duplicates, keeping page and categories", () => {
	const withPage = entry({ content: "같은 문장 입니다.", sourcePage: "17" });
	const withCat = entry({ content: "같은 문장  입니다.", sourcePage: "", knowledgeBaseUniqueAttribute: "c1" });
	const b = parseSnbak(makeSnbak([withPage, withCat], [{ name: "Sermon", uniqueAttribute: "c1" }]));
	const hs = b.books[0].highlights;
	assert.equal(hs.length, 1);
	assert.equal(hs[0].page, 17);
	assert.deepEqual(hs[0].categories, ["Sermon"]);
	assert.equal(hs[0].ids.length, 2);
	assert.equal(b.rawCount, 2);
	assert.equal(b.highlightCount, 1);

	const unmerged = parseSnbak(makeSnbak([withPage, withCat]), { mergeDuplicates: false });
	assert.equal(unmerged.books[0].highlights.length, 2);
});

test("sorts by page then position, skips deleted entries", () => {
	const b = parseSnbak(
		makeSnbak([entry({ content: "p9", sourcePage: "9" }), entry({ content: "p2", sourcePage: "2" }), entry({ content: "gone", state: 1 })]),
	);
	assert.deepEqual(b.books[0].highlights.map((h) => h.text), ["p2", "p9"]);
});

test("rejects a backup without knowledge.json", () => {
	assert.throws(() => parseSnbak(new Uint8Array([80, 75, 5, 6, ...new Array(18).fill(0)])));
});

test("cleans noisy file names", () => {
	assert.equal(cleanTitle("Rediscovering an Evangelical Heritage (Donald W. Dayton)9781441246431_English (Z-Library).epub"), "Rediscovering an Evangelical Heritage (Donald W. Dayton)");
	assert.equal(cleanTitle("누가 내 가족인가_.pdf.tmp"), "누가 내 가족인가");
	assert.equal(cleanTitle("The Gospel of John_ A Theological Commentary.epub"), "The Gospel of John: A Theological Commentary");
});
