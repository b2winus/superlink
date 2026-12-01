// Book identity: metadata read from the EPUB on the Supernote, ISBN/title normalization.
// No Obsidian imports (testable in Node).

import { unzipSync, strFromU8 } from "fflate";
import { str } from "./util";

export interface BookMeta {
	title: string;
	authors: string[];
	/** ISBN-13 (converted from ISBN-10 when needed) */
	isbn: string;
	/** Calibre's book uuid, present when the EPUB was sent/converted by Calibre */
	calibreUuid: string;
}

function decodeEntities(s: string): string {
	return s
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(parseInt(n, 10)))
		.replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
		.replace(/&amp;/g, "&");
}

/** Converts any ISBN-10/13 string to a bare ISBN-13, or "" if it isn't one. */
export function normalizeIsbn(raw: unknown): string {
	const s = str(raw)
		.toUpperCase()
		.replace(/^URN:ISBN:/, "")
		.replace(/[^0-9X]/g, "");
	if (/^97[89]\d{10}$/.test(s)) return s;
	if (/^\d{9}[\dX]$/.test(s)) {
		const core = "978" + s.slice(0, 9);
		let sum = 0;
		for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 ? 3 : 1);
		return core + String((10 - (sum % 10)) % 10);
	}
	return "";
}

/** Title key for loose matching: NFC, lowercase, no spaces/punctuation, no subtitle after ":" */
export function titleKey(title: string): string {
	return title
		.normalize("NFC")
		.toLowerCase()
		.replace(/\(.*?\)|\[.*?\]/g, "")
		.split(/[:：]/)[0]
		.replace(/[^\p{L}\p{N}]/gu, "");
}

/** Finds an ISBN inside a file name such as "...9781441246431_English (Z-Library).epub" */
export function isbnFromFileName(name: string): string {
	const m = /(97[89]\d{10})/.exec(name.replace(/[-\s]/g, ""));
	return m ? m[1] : "";
}

/** Reads title, authors, ISBN and Calibre uuid from an EPUB's package document (OPF). */
export function readEpubMeta(bytes: Uint8Array): BookMeta | null {
	let files: Record<string, Uint8Array>;
	try {
		files = unzipSync(bytes, { filter: (f) => /container\.xml$/i.test(f.name) || /\.opf$/i.test(f.name) });
	} catch {
		return null;
	}
	const container = Object.keys(files).find((n) => /META-INF\/container\.xml$/i.test(n));
	let opfName: string | undefined;
	if (container) {
		const m = /full-path\s*=\s*"([^"]+\.opf)"/i.exec(strFromU8(files[container]));
		if (m) opfName = Object.keys(files).find((n) => n === m[1] || n.endsWith("/" + m[1]));
	}
	opfName ??= Object.keys(files).find((n) => /\.opf$/i.test(n));
	if (!opfName) return null;
	const opf = strFromU8(files[opfName]);

	const all = (tag: string) =>
		[...opf.matchAll(new RegExp(`<dc:${tag}\\b([^>]*)>([\\s\\S]*?)</dc:${tag}>`, "gi"))].map((m) => ({
			attrs: m[1],
			value: decodeEntities(m[2].replace(/<[^>]+>/g, "")).trim(),
		}));

	const title = all("title")[0]?.value ?? "";
	const authors = all("creator")
		.map((c) => c.value)
		.filter(Boolean);
	let isbn = "";
	let calibreUuid = "";
	for (const id of all("identifier")) {
		const attrs = id.attrs.toLowerCase();
		if (!calibreUuid && (/scheme\s*=\s*"calibre"/.test(attrs) || /id\s*=\s*"calibre_id"/.test(attrs))) {
			if (/^[0-9a-f-]{32,36}$/i.test(id.value)) calibreUuid = id.value.toLowerCase();
		}
		if (!calibreUuid && /id\s*=\s*"uuid_id"/.test(attrs) && /^(urn:uuid:)?[0-9a-f-]{32,36}$/i.test(id.value)) {
			calibreUuid = id.value.replace(/^urn:uuid:/i, "").toLowerCase();
		}
		if (!isbn && (/scheme\s*=\s*"isbn"/.test(attrs) || /isbn/i.test(id.value) || /^[\d-]{10,17}X?$/i.test(id.value))) {
			isbn = normalizeIsbn(id.value);
		}
	}
	// EPUB 3 style: <meta refines="#id" property="identifier-type">15</meta> is rare; ISBN as plain value covered above
	return { title: title.normalize("NFC"), authors: authors.map((a) => a.normalize("NFC")), isbn, calibreUuid };
}
