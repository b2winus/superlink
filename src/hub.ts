// The Bookdrop book note is the "hub" for a book: SuperLink writes Supernote highlights into a
// section of it. This module finds the hub for a Supernote book and edits only SuperLink's section.
// No Obsidian imports (testable in Node).

import { normalizeIsbn, titleKey, type BookMeta } from "./bookMeta";

/** Section names used by earlier versions; content keeps going into an existing one. */
export const LEGACY_HUB_HEADINGS = ["Supernote 하일라이트", "Supernote highlights"];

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

/** Index of the first `## name` line (outside code blocks) whose name is in `names`, or -1. */
function findH2(lines: string[], names: string[]): number {
	const targets = names.map((h) => h.trim().toLowerCase());
	let inCode = false;
	for (let i = 0; i < lines.length; i++) {
		if (/^\s*(```|~~~)/.test(lines[i])) inCode = !inCode;
		if (inCode) continue;
		const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
		if (m && m[1].length === 2 && targets.includes(m[2].trim().toLowerCase())) return i;
	}
	return -1;
}

/**
 * Inserts `block` at the end of the `## heading` section (before the next heading of level 1–2).
 * When the section is missing it is created just above `## 메모` / `## Notes`, or at the end of the
 * note if there is no such heading. Text outside the section is untouched.
 */
export function appendToSection(content: string, heading: string, block: string, aliases: string[] = []): string {
	const lines = content.split("\n");
	const start = findH2(lines, [heading, ...aliases]);
	if (start < 0) {
		const before = findH2(lines, BEFORE_HEADINGS);
		const section = `## ${heading}\n\n${block.trim()}\n`;
		if (before < 0) return content.replace(/\s*$/, "") + "\n\n" + section;
		const head = lines.slice(0, before).join("\n").replace(/\s*$/, "");
		return (head ? head + "\n\n" : "") + section + "\n" + lines.slice(before).join("\n");
	}
	let inCode = false;
	let end = lines.length;
	for (let i = start + 1; i < lines.length; i++) {
		if (/^\s*(```|~~~)/.test(lines[i])) inCode = !inCode;
		if (inCode) continue;
		const m = /^(#{1,6})\s/.exec(lines[i]);
		if (m && m[1].length <= 2) {
			end = i;
			break;
		}
	}
	const before = lines.slice(0, end).join("\n").replace(/\s*$/, "");
	const after = lines.slice(end).join("\n");
	const sep = before.endsWith(lines[start]) ? "\n\n" : "\n\n";
	return before + sep + block.trim() + "\n" + (after ? "\n" + after : "");
}
