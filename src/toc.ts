// Table of contents for a Supernote note: handwritten titles (as image regions) and starred keywords (as text).
// No Obsidian imports (testable in Node).

import { str } from "./util";

export interface TocEntry {
	kind: "title" | "keyword";
	/** 1-indexed page */
	page: number;
	/** Title level (1 = top) for titles; 0 for keywords */
	level: number;
	/** Keyword text (titles are handwriting, so they have no text) */
	text: string;
	/** Region of the page that holds the title: x, y, width, height in page pixels */
	rect: [number, number, number, number] | null;
	/** Vertical position on the page, for ordering */
	y: number;
}

interface NoteLike {
	pageWidth: number;
	pageHeight: number;
	titles?: Record<string, Array<Record<string, unknown>>>;
	keywords?: Record<string, Array<Record<string, unknown>>>;
}

function parseRect(v: unknown, pageW: number, pageH: number): [number, number, number, number] | null {
	const parts = (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((x) => parseInt(String(x), 10));
	if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
	// Supernote stores left, top, width, height (as in supernotelib's TITLERECTORI handling)
	let [x, y, w, h] = parts;
	x = Math.max(0, Math.min(x, pageW - 1));
	y = Math.max(0, Math.min(y, pageH - 1));
	w = Math.max(1, Math.min(w, pageW - x));
	h = Math.max(1, Math.min(h, pageH - y));
	if (w < 4 || h < 4) return null;
	return [x, y, w, h];
}

/** Page number is encoded in the first four characters of the footer key (e.g. "0003..."). */
function pageFromKey(key: string): number {
	const n = parseInt(key.slice(0, 4), 10);
	return Number.isFinite(n) && n > 0 ? n : 0;
}

export function buildToc(note: NoteLike): TocEntry[] {
	const out: TocEntry[] = [];
	for (const [key, list] of Object.entries(note.titles ?? {})) {
		for (const t of list) {
			const page = pageFromKey(key) || parseInt(str(t.TITLEPAGE, "0"), 10);
			if (!page) continue;
			const rect = parseRect(t.TITLERECTORI ?? t.TITLERECT, note.pageWidth, note.pageHeight);
			out.push({
				kind: "title",
				page,
				level: Math.max(1, parseInt(str(t.TITLELEVEL, "1"), 10) || 1),
				text: "",
				rect,
				y: rect ? rect[1] : 0,
			});
		}
	}
	for (const [key, list] of Object.entries(note.keywords ?? {})) {
		for (const k of list) {
			const text = str(k.KEYWORD).trim();
			if (!text) continue;
			const page = pageFromKey(key) || parseInt(str(k.KEYWORDPAGE, "0"), 10);
			if (!page) continue;
			const rect = parseRect(k.KEYWORDRECTORI ?? k.KEYWORDRECT, note.pageWidth, note.pageHeight);
			out.push({ kind: "keyword", page, level: 0, text, rect, y: rect ? rect[1] : 0 });
		}
	}
	// de-duplicate keywords repeated on the same page
	const seen = new Set<string>();
	const unique = out.filter((e) => {
		if (e.kind !== "keyword") return true;
		const k = `${e.page}:${e.text}`;
		if (seen.has(k)) return false;
		seen.add(k);
		return true;
	});
	unique.sort((a, b) => a.page - b.page || a.y - b.y);
	return unique;
}
