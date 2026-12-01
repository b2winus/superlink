// Parser for Supernote Digest backups (.snbak).
// A .snbak is a zip archive containing:
//   backup/DIGEST/knowledge.json        – every highlight / digest
//   backup/DIGEST/knowledge_bases.json  – Digest categories
//   backup/DIGEST/handwrite/<md5>.mark  – handwritten comments
// This module has no Obsidian imports so it can be tested in Node.

import { unzipSync } from "fflate";

export interface RawKnowledge {
	id: number;
	content: string;
	commentStr?: string;
	commentHandwriteName?: string;
	creationTime: number;
	lastModifiedTime: number;
	knowledgeBaseUniqueAttribute?: string;
	metadata?: string;
	sourcePage?: string;
	sourcePath: string;
	sourceType: number;
	state?: number;
}

interface RawKnowledgeBase {
	name: string;
	uniqueAttribute: string;
	state?: number;
}

export interface Highlight {
	/** Stable id used to avoid importing the same highlight twice. */
	id: string;
	/** All device ids merged into this highlight (duplicates of the same passage). */
	ids: string[];
	text: string;
	comment: string;
	/** File name of the handwritten comment (.mark) inside the backup, if any. */
	handwriteName: string | null;
	page: number | null;
	chapter: number;
	position: number;
	created: number;
	modified: number;
	categories: string[];
	sourcePath: string;
}

export interface Book {
	/** Grouping key: NFC-normalized file name (books moved between folders stay one book). */
	key: string;
	fileName: string;
	title: string;
	extension: string;
	/** Most recently used full path on the device. */
	latestPath: string;
	highlights: Highlight[];
}

export interface Backup {
	books: Book[];
	categories: string[];
	highlightCount: number;
	/** Entries in the backup before merging duplicates. */
	rawCount: number;
	/** Returns the raw bytes of a handwritten comment (.mark) by file name. */
	getHandwrite(name: string): Uint8Array | null;
}

const decoder = new TextDecoder();

function nfc(s: string): string {
	return s.normalize("NFC");
}

export function baseName(path: string): string {
	const parts = path.split("/");
	return parts[parts.length - 1] || path;
}

/** Turns a device file name into a readable book title. */
export function cleanTitle(fileName: string): string {
	let t = fileName.replace(/\.(pdf|epub|cbz|fb2|xps|mobi|txt|docx|tmp)$/gi, "");
	t = t.replace(/\.(pdf|epub)$/i, ""); // e.g. "name.pdf.tmp"
	t = t.replace(/\s*\(Z-Library\)\s*/gi, " ");
	t = t.replace(/_English\b/gi, "");
	t = t.replace(/97[89]\d{10}/g, ""); // ISBN-13
	t = t.replace(/_\s/g, ": ");
	t = t.replace(/\s{2,}/g, " ").trim();
	t = t.replace(/[_\s]+$/g, "");
	return t || fileName;
}

function parseLocation(meta: string | undefined): { chapter: number; position: number; id: string | null } {
	if (!meta) return { chapter: 0, position: 0, id: null };
	try {
		const m = JSON.parse(meta) as { document_location_data?: unknown; unique_identifier?: unknown };
		let chapter = 0;
		let position = 0;
		if (typeof m.document_location_data === "string") {
			const loc = JSON.parse(m.document_location_data) as unknown;
			if (Array.isArray(loc) && loc.length) {
				const first = loc[0] as { chapter?: unknown; startPosition?: unknown };
				chapter = Number(first.chapter) || 0;
				position = Number(first.startPosition) || 0;
			}
		}
		return { chapter, position, id: typeof m.unique_identifier === "string" ? m.unique_identifier : null };
	} catch {
		return { chapter: 0, position: 0, id: null };
	}
}

export function compareHighlights(a: Highlight, b: Highlight): number {
	const pa = a.page ?? Number.MAX_SAFE_INTEGER;
	const pb = b.page ?? Number.MAX_SAFE_INTEGER;
	if (pa !== pb) return pa - pb;
	if (a.chapter !== b.chapter) return a.chapter - b.chapter;
	if (a.position !== b.position) return a.position - b.position;
	return a.created - b.created;
}

function dedupeKey(text: string): string {
	return text.replace(/\s+/g, "");
}

/**
 * The device often stores the same passage twice (e.g. a highlight with a page number and
 * a digest copy filed into a category). Merge them, keeping the best of each.
 */
export function mergeDuplicates(list: Highlight[]): Highlight[] {
	const byText = new Map<string, Highlight>();
	const out: Highlight[] = [];
	for (const h of [...list].sort((a, b) => a.created - b.created)) {
		const key = dedupeKey(h.text);
		const prev = byText.get(key);
		if (!prev) {
			byText.set(key, h);
			out.push(h);
			continue;
		}
		prev.ids.push(...h.ids);
		if (prev.page === null && h.page !== null) {
			prev.page = h.page;
			prev.chapter = h.chapter;
			prev.position = h.position;
		}
		for (const c of h.categories) if (!prev.categories.includes(c)) prev.categories.push(c);
		if (h.comment && !prev.comment.includes(h.comment)) prev.comment = prev.comment ? `${prev.comment}\n${h.comment}` : h.comment;
		if (!prev.handwriteName && h.handwriteName) prev.handwriteName = h.handwriteName;
		prev.modified = Math.max(prev.modified, h.modified);
	}
	return out;
}

export function parseSnbak(bytes: Uint8Array, opts: { mergeDuplicates?: boolean } = {}): Backup {
		const files = unzipSync(bytes, {
		filter: (f) => /knowledge(_bases)?\.json$/i.test(f.name),
	});

	const knowledgeName = Object.keys(files).find((n) => /(^|\/)knowledge\.json$/i.test(n));
	if (!knowledgeName) {
		throw new Error("knowledge.json not found in backup. Make sure 'Digest' was checked when backing up.");
	}
	const raw: unknown = JSON.parse(decoder.decode(files[knowledgeName]));
	if (!Array.isArray(raw)) throw new Error("knowledge.json has an unexpected format.");

	const categoryMap = new Map<string, string>();
	const basesName = Object.keys(files).find((n) => /knowledge_bases\.json$/i.test(n));
	if (basesName) {
		try {
			const bases = JSON.parse(decoder.decode(files[basesName])) as RawKnowledgeBase[];
			for (const b of bases) if (b.uniqueAttribute) categoryMap.set(b.uniqueAttribute, b.name);
		} catch {
			/* categories are optional */
		}
	}

	const bookMap = new Map<string, Book>();
	let count = 0;
	for (const k of raw as RawKnowledge[]) {
		if (!k || typeof k.content !== "string" || !k.sourcePath) continue;
		if (k.state !== undefined && k.state !== 0) continue; // deleted / pending removal
		const fileName = nfc(baseName(k.sourcePath));
		const key = fileName.toLowerCase();
		const loc = parseLocation(k.metadata);
		const pageNum = k.sourcePage ? parseInt(k.sourcePage, 10) : NaN;
		const id = loc.id ?? `${k.creationTime}`;
		const category = k.knowledgeBaseUniqueAttribute ? categoryMap.get(k.knowledgeBaseUniqueAttribute) : undefined;
		const h: Highlight = {
			id,
			ids: [id],
			text: nfc(k.content).trim(),
			comment: nfc(k.commentStr ?? "").trim(),
			handwriteName: k.commentHandwriteName || null,
			page: Number.isFinite(pageNum) ? pageNum : null,
			chapter: loc.chapter,
			position: loc.position,
			created: k.creationTime,
			modified: k.lastModifiedTime ?? k.creationTime,
			categories: category ? [category] : [],
			sourcePath: nfc(k.sourcePath),
		};
		let book = bookMap.get(key);
		if (!book) {
			const ext = (fileName.replace(/\.tmp$/i, "").match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
			book = { key, fileName, title: cleanTitle(fileName), extension: ext, latestPath: h.sourcePath, highlights: [] };
			bookMap.set(key, book);
		}
		book.highlights.push(h);
		count++;
	}

	const books = [...bookMap.values()];
	let total = 0;
	for (const b of books) {
		if (opts.mergeDuplicates !== false) b.highlights = mergeDuplicates(b.highlights);
		b.highlights.sort(compareHighlights);
		total += b.highlights.length;
		const newest = b.highlights.reduce((a, c) => (c.modified > a.modified ? c : a));
		b.latestPath = newest.sourcePath;
	}
	books.sort((a, b) => a.title.localeCompare(b.title, "ko"));

	let handwriteCache: Record<string, Uint8Array> | null = null;
	return {
		books,
		categories: [...categoryMap.values()],
		highlightCount: total,
		rawCount: count,
		getHandwrite(name: string) {
			if (!handwriteCache) {
				handwriteCache = unzipSync(bytes, { filter: (f) => /\/handwrite\/[^/]+$/i.test(f.name) });
			}
			const hit = Object.keys(handwriteCache).find((n) => n.endsWith("/" + name));
			return hit ? handwriteCache[hit] : null;
		},
	};
}
