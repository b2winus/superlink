// Turns highlights into Markdown. No Obsidian imports (testable in Node).

import type { Book, Highlight } from "./snbak";
import type { BookMeta } from "./bookMeta";

export type HighlightFormat = "callout" | "blockquote" | "plain" | "custom";

export interface FormatOptions {
	format: HighlightFormat;
	calloutType: string;
	calloutFolded: boolean;
	customTemplate: string;
	showPage: boolean;
	showDate: boolean;
	showCategory: boolean;
	/** Formats a timestamp (ms) as a date string. */
	formatDate: (ms: number) => string;
	pageLabel: string; // e.g. "p."
	commentLabel: string; // e.g. "메모"
	handwritingLabel: string; // e.g. "손글씨 메모"
	/** Section heading used in book notes when the setting is empty */
	hubHeadingDefault: string;
}

export const DEFAULT_CUSTOM_TEMPLATE = `> {{text}}
>
> — p. {{page}} · {{date}} {{category}}
>
> {{comment}}
>
> {{handwriting}}
>
> {{image}}`;

/** Hidden marker placed before every highlight; lets re-imports skip existing ones. */
export function markerFor(id: string): string {
	return `%% superlink:${id} %%`;
}

export const MARKER_RE = /%% superlink:([^\s%]+) %%/g;

export function existingIds(content: string): Set<string> {
	const ids = new Set<string>();
	for (const m of content.matchAll(MARKER_RE)) ids.add(m[1]);
	return ids;
}

export function categoryTags(categories: string[]): string {
	return categories
		.map((c) => "#supernote/" + c.trim().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}_\-/]/gu, ""))
		.join(" ");
}

/** True if any of the highlight's ids is already in the note. */
export function alreadyImported(h: Highlight, ids: Set<string>): boolean {
	return h.ids.some((id) => ids.has(id));
}

function quoteLines(text: string): string {
	return text
		.split(/\r?\n/)
		.map((l) => (l.trim() ? `> ${l}` : ">"))
		.join("\n");
}

function metaLine(h: Highlight, o: FormatOptions): string {
	const parts: string[] = [];
	if (o.showPage && h.page !== null) parts.push(`${o.pageLabel} ${h.page}`);
	if (o.showDate) parts.push(o.formatDate(h.created));
	let line = parts.join(" · ");
	if (o.showCategory && h.categories.length) line = (line ? line + " " : "") + categoryTags(h.categories);
	return line;
}

/**
 * @param imageLink        wiki-embed for the handwritten comment image, or "" if none
 * @param handwritingText  OCR text of the handwritten comment, or "" if none
 */
export function renderHighlight(h: Highlight, imageLink: string, o: FormatOptions, handwritingText = ""): string {
	const marker = markerFor(h.id);
	const meta = metaLine(h, o);
	const commentText = h.comment ? `${o.commentLabel}: ${h.comment}` : "";
	const hwText = handwritingText ? `✍️ ${o.handwritingLabel}: ${handwritingText.replace(/\s*\n\s*/g, " ")}` : "";

	switch (o.format) {
		case "callout": {
			const fold = o.calloutFolded ? "-" : "";
			const lines = [`> [!${o.calloutType || "quote"}]${fold} ${meta}`.trimEnd(), quoteLines(h.text)];
			if (commentText) lines.push(">", quoteLines(commentText));
			if (hwText) lines.push(">", quoteLines(hwText));
			if (imageLink) lines.push(">", `> ${imageLink}`);
			return `${marker}\n${lines.join("\n")}`;
		}
		case "blockquote": {
			const lines = [quoteLines(h.text)];
			if (meta) lines.push(">", `> — ${meta}`);
			if (commentText) lines.push("", commentText);
			if (hwText) lines.push("", hwText);
			if (imageLink) lines.push("", imageLink);
			return `${marker}\n${lines.join("\n")}`;
		}
		case "plain": {
			const lines = [h.text];
			if (meta) lines.push("", `*${meta}*`);
			if (commentText) lines.push("", commentText);
			if (hwText) lines.push("", hwText);
			if (imageLink) lines.push("", imageLink);
			return `${marker}\n${lines.join("\n")}`;
		}
		case "custom":
		default: {
			const tpl = o.customTemplate || DEFAULT_CUSTOM_TEMPLATE;
			const textInline = h.text.replace(/\r?\n/g, " ");
			const vars: Record<string, string> = {
				text: textInline,
				page: h.page !== null ? String(h.page) : "",
				date: o.formatDate(h.created),
				category: categoryTags(h.categories),
				comment: commentText,
				handwriting: hwText,
				image: imageLink,
				id: h.id,
			};
			const out: string[] = [];
			for (const line of tpl.split("\n")) {
				const hasVar = /\{\{\w+\}\}/.test(line);
				const filled = line.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in vars ? vars[k] : m));
				// drop a line whose variables were all empty (e.g. no comment, no image)
				if (hasVar && filled.replace(/[>\-—·\s]/g, "") === "" ) continue;
				out.push(filled.trimEnd());
			}
			// collapse runs of empty quote lines left behind by dropped variables
			const compact = out.filter((l, i) => !(l === ">" && (i === out.length - 1 || out[i + 1] === ">")));
			return `${marker}\n${compact.join("\n").trimEnd()}`;
		}
	}
}

export function yamlString(s: string): string {
	return JSON.stringify(s);
}

export function renderBookHeader(book: Book, count: number, today: string, meta: BookMeta | null = null): string {
	const extra: string[] = [];
	if (meta?.authors.length) extra.push(`author: ${JSON.stringify(meta.authors)}`);
	if (meta?.isbn) extra.push(`isbn: ${yamlString(meta.isbn)}`);
	if (meta?.calibreUuid) extra.push(`calibre_uuid: ${yamlString(meta.calibreUuid)}`);
	return [
		"---",
		`title: ${yamlString(book.title)}`,
		...extra,
		`source_file: ${yamlString(book.fileName)}`,
		`source_path: ${yamlString(book.latestPath)}`,
		`format: ${book.extension || "unknown"}`,
		`highlights: ${count}`,
		`last_imported: ${today}`,
		`superlink_book: ${yamlString(book.key)}`,
		"tags:",
		"  - supernote",
		"  - highlights",
		"---",
		"",
		`# ${book.title}`,
		"",
	].join("\n");
}
