import { test } from "node:test";
import assert from "node:assert/strict";
import { buildToc } from "../src/toc";

test("builds a table of contents from titles and keywords, ordered by page and position", () => {
	const toc = buildToc({
		pageWidth: 1404,
		pageHeight: 1872,
		titles: {
			"00030500": [{ TITLELEVEL: "2", TITLERECTORI: ["100", "500", "600", "80"] }],
			"00010100": [{ TITLELEVEL: "1", TITLERECTORI: "100,100,800,90" }],
		},
		keywords: {
			"00020300": [{ KEYWORD: "은혜", KEYWORDRECTORI: ["50", "300", "200", "40"] }],
			"00020301": [{ KEYWORD: "은혜" }],
			"00010900": [{ KEYWORD: "" }],
		},
	});
	assert.deepEqual(
		toc.map((e) => [e.kind, e.page, e.level, e.text]),
		[["title", 1, 1, ""], ["keyword", 2, 0, "은혜"], ["title", 3, 2, ""]],
	);
	assert.deepEqual(toc[0].rect, [100, 100, 800, 90]);
});

test("clamps rectangles to the page", () => {
	const [e] = buildToc({ pageWidth: 1000, pageHeight: 1000, titles: { "0001": [{ TITLERECTORI: "900,950,300,200" }] } });
	assert.deepEqual(e.rect, [900, 950, 100, 50]);
});
