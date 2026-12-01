// The Bookdrop book note is the "hub" for a book: SuperLink writes Supernote highlights into a
// section of it. This module finds the hub for a Supernote book and edits only SuperLink's section.
// No Obsidian imports (testable in Node).

import { normalizeIsbn, titleKey, type BookMeta } from "./bookMeta";

/** Section names used by earlier versions; content keeps going into an existing one. */
export const LEGACY_HUB_HEADINGS = ["Supernote Highlights", "Supernote 하일라이트"];

export interface NoteCandidate<F = unknown> {
	file: F;
	path: string;
	title: string;
	authors: string[];
	isbn: string;
	calibreUuid: string;
	/** superlink_book key already written into the note */
	superlinkKey: string;
	/** created by SuperLink itself (a stand-alone highlights note, not a book note) */
	isSuperlinkNote: boolean;
	/** looks like a book note (Bookdrop: isbn or #book tag) */
	isBookNote: boolean;
}

export type MatchHow = "linked" | "calibre" | "isbn" | "title";

export interface HubMatch<F = unknown> {
	candidate: NoteCandidate<F>;
	how: MatchHow;
}

function asArray(v: unknown): string[] {
	if (Array.isArray(v)) return v.map((x) => String(x));
	if (typeof v === "string" && v.trim()) return [v];
	return [];
}

/** Builds a candidate from a note's path and frontmatter. */
export function candidateFrom<F>(file: F, path: string, fm: Record<string, unknown> | undefined): NoteCandidate<F> | null {
	if (!fm) return null;
	const tags = asArray(fm.tags).map((t) => t.replace(/^#/, "").toLowerCase());
	const isbn = normalizeIsbn(fm.isbn ?? fm.isbn13 ?? fm.isbn10);
	const calibreUuid = typeof fm.calibre_uuid === "string" ? fm.calibre_uuid.toLowerCase() : "";
	const superlinkKey = typeof fm.superlink_book === "string" ? fm.superlink_book : "";
	const isSuperlinkNote = superlinkKey !== "" && "source_file" in fm;
	const isBookNote = !isSuperlinkNote && (isbn !== "" || tags.includes("book") || tags.includes("books"));
	if (!isBookNote && !isSuperlinkNote && !superlinkKey && !calibreUuid) return null;
	const title = typeof fm.title === "string" ? fm.title : (path.split("/").pop() ?? "").replace(/\.md$/, "");
	return {
		file,
		path,
		title: title.normalize("NFC"),
		authors: asArray(fm.author ?? fm.authors).map((a) => a.replace(/^\[\[|\]\]$/g, "")),
		isbn,
		calibreUuid,
		superlinkKey,
		isSuperlinkNote,
		isBookNote,
	};
}

/**
 * Finds the book note for a Supernote book. Order: a note already linked to this book,
 * the Calibre uuid, the ISBN, then an exact (normalized) title match.
 * Title matches that are only partial are returned as suggestions, never used automatically.
 */
export function findHub<F>(
	bookKey: string,
	bookTitle: string,
	meta: BookMeta | null,
	fileIsbn: string,
	candidates: NoteCandidate<F>[],
): { match: HubMatch<F> | null; suggestions: NoteCandidate<F>[] } {
	const hubs = candidates.filter((c) => c.isBookNote);

	const linked = hubs.find((c) => c.superlinkKey === bookKey);
	if (linked) return { match: { candidate: linked, how: "linked" }, suggestions: [] };

	if (meta?.calibreUuid) {
		const c = hubs.find((x) => x.calibreUuid && x.calibreUuid === meta.calibreUuid);
		if (c) return { match: { candidate: c, how: "calibre" }, suggestions: [] };
	}
	const isbn = meta?.isbn || fileIsbn;
	if (isbn) {
		const c = hubs.find((x) => x.isbn === isbn);
		if (c) return { match: { candidate: c, how: "isbn" }, suggestions: [] };
	}

	const keys = [titleKey(meta?.title ?? ""), titleKey(bookTitle)].filter((k) => k.length >= 2);
	const exact = hubs.filter((c) => keys.includes(titleKey(c.title)) && !c.superlinkKey);
	if (exact.length === 1) return { match: { candidate: exact[0], how: "title" }, suggestions: [] };

	// partial title overlap -> suggestions only
	const suggestions = hubs
		.filter((c) => {
			const k = titleKey(c.title);
			return k.length >= 3 && keys.some((b) => b.length >= 3 && (b.includes(k) || k.includes(b)));
		})
		.slice(0, 5);
	return { match: null, suggestions: exact.length > 1 ? exact : suggestions };
}

/** A new section goes just above Bookdrop's memo section (where the user writes), like ExCalibre's. */
export const BEFORE_HEADINGS = ["메모", "Notes"];
