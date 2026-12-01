import { test } from "node:test";
import assert from "node:assert/strict";
import { renderHighlight, existingIds, DEFAULT_CUSTOM_TEMPLATE, FormatOptions } from "../src/format";
import type { Highlight } from "../src/snbak";

const h: Highlight = { id: "a1", ids: ["a1"], text: "본문", comment: "", handwriteName: null, page: 3, chapter: 0, position: 0, created: Date.UTC(2026, 0, 1), modified: 0, categories: ["Bible Verses"], sourcePath: "" };
const o: FormatOptions = { format: "callout", calloutType: "quote", calloutFolded: false, customTemplate: DEFAULT_CUSTOM_TEMPLATE, showPage: true, showDate: true, showCategory: true, formatDate: () => "2026-01-01", pageLabel: "p.", commentLabel: "메모", handwritingLabel: "손글씨 메모" };

test("callout", () => {
	assert.equal(renderHighlight(h, "", o), "%% superlink:a1 %%\n> [!quote] p. 3 · 2026-01-01 #supernote/Bible-Verses\n> 본문");
	assert.match(renderHighlight(h, "", { ...o, calloutFolded: true, calloutType: "cite" }), /> \[!cite\]- /);
});

test("blockquote and plain", () => {
	assert.equal(renderHighlight(h, "", { ...o, format: "blockquote", showCategory: false }), "%% superlink:a1 %%\n> 본문\n>\n> — p. 3 · 2026-01-01");
	assert.equal(renderHighlight({ ...h, comment: "c" }, "![[x.png]]", { ...o, format: "plain", showDate: false, showCategory: false }), "%% superlink:a1 %%\n본문\n\n*p. 3*\n\n메모: c\n\n![[x.png]]");
});

test("custom template drops empty lines", () => {
	assert.equal(renderHighlight({ ...h, categories: [] }, "", { ...o, format: "custom" }), "%% superlink:a1 %%\n> 본문\n>\n> — p. 3 · 2026-01-01");
	assert.match(renderHighlight(h, "![[i.png]]", { ...o, format: "custom" }), />\n> !\[\[i\.png\]\]$/);
});

test("markers round-trip", () => {
	const text = renderHighlight(h, "", o) + "\n\n" + renderHighlight({ ...h, id: "b2", ids: ["b2"] }, "", o);
	assert.deepEqual([...existingIds(text)], ["a1", "b2"]);
});

test("handwriting OCR text is included in every format", () => {
	for (const format of ["callout", "blockquote", "plain", "custom"] as const) {
		const out = renderHighlight(h, "", { ...o, format }, "읽은\n글씨");
		assert.match(out, /✍️ 손글씨 메모: 읽은 글씨/, format);
	}
});
