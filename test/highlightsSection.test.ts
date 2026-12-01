import { test } from "node:test";
import assert from "node:assert/strict";
import { appendToSubsection, migrateLegacySection, type SectionSpec } from "../src/highlightsSection";

const SN: SectionSpec = { top: "Highlights", sub: "Supernote", legacy: ["Supernote Highlights", "Supernote 하일라이트"], before: ["메모", "Notes"] };
const CAL: SectionSpec = { top: "Highlights", sub: "Calibre", legacy: ["Calibre Highlights", "Calibre 하이라이트"], before: ["메모", "Notes"] };

const bookdrop = "---\ntitle: A\n---\n\n# A\n\n## 인용\n\n> 내 인용\n\n## 메모\n\n내 메모\n";

test("creates ## Highlights › ### Supernote above Bookdrop's notes", () => {
	const out = appendToSubsection(bookdrop, SN, "> [!quote] p. 1 #supernote %%sl:a%%\n> one");
	assert.equal(out, "---\ntitle: A\n---\n\n# A\n\n## 인용\n\n> 내 인용\n\n## Highlights\n\n### Supernote\n\n> [!quote] p. 1 #supernote %%sl:a%%\n> one\n\n## 메모\n\n내 메모\n");
});

test("both plugins share one section, each in its own sub-section", () => {
	let note = appendToSubsection(bookdrop, SN, "> s1");
	note = appendToSubsection(note, CAL, "#### 1장\n\n> c1");
	note = appendToSubsection(note, SN, "> s2");
	assert.equal(note, "---\ntitle: A\n---\n\n# A\n\n## 인용\n\n> 내 인용\n\n## Highlights\n\n### Supernote\n\n> s1\n\n> s2\n\n### Calibre\n\n#### 1장\n\n> c1\n\n## 메모\n\n내 메모\n");
});

test("moves an older section into the sub-section and demotes its headings", () => {
	const old = "# A\n\n## Calibre Highlights\n\n### 1장\n\n> c1\n\n## 메모\n\nx\n";
	assert.equal(migrateLegacySection(old, CAL), "# A\n\n## Highlights\n\n### Calibre\n\n#### 1장\n\n> c1\n\n## 메모\n\nx\n");
	// older SuperLink section joins an existing shared section
	const mixed = "# A\n\n## Highlights\n\n### Calibre\n\n> c1\n\n## Supernote 하일라이트\n\n> s1\n";
	assert.equal(appendToSubsection(mixed, SN, "> s2"), "# A\n\n## Highlights\n\n### Calibre\n\n> c1\n\n### Supernote\n\n> s1\n\n> s2\n");
	assert.equal(migrateLegacySection(bookdrop, SN), bookdrop);
});

test("ignores headings inside code fences and works without Bookdrop's notes", () => {
	const fenced = "# A\n\n```\n## Highlights\n```\n";
	assert.equal(appendToSubsection(fenced, SN, "> s"), "# A\n\n```\n## Highlights\n```\n\n## Highlights\n\n### Supernote\n\n> s\n");
});
