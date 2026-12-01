// Links drawn in Supernote notes (the device's "Link" feature). No Obsidian imports (testable in Node).
//
// Each link has a rectangle on its page (LINKRECT: x,y,w,h) and a target:
//   LINKFILE   base64 of the target's absolute device path, e.g. /storage/emulated/0/Note/Folder/MyNote.note
//              (may also be a web address for web links)
//   LINKFILEID the target note's FILE_ID (matches the target's header FILE_ID)
//   PAGEID     the target page's PAGEID inside the target note ("0"/"none" = no specific page)
// The page a link is drawn on is the first four characters of its footer key.

export type LinkTarget =
	| { kind: "note"; devicePath: string; fileId: string; pageId: string | null; sameNote: boolean }
	| { kind: "url"; url: string }
	| { kind: "file"; devicePath: string };

export interface NoteLink {
	page: number;
	rect: [number, number, number, number];
	target: LinkTarget;
	/** Short human label for tooltips */
	label: string;
}

interface NoteLike {
	pageWidth: number;
	pageHeight: number;
	header?: Record<string, unknown>;
	links?: Record<string, Array<Record<string, unknown>>>;
}

/** Decodes base64 as UTF-8 (atob alone mangles Korean and other non-Latin file names). */
export function decodeBase64Utf8(b64: string): string {
	try {
		const bin = atob(b64.trim());
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return new TextDecoder("utf-8").decode(bytes).normalize("NFC");
	} catch {
		return "";
	}
}

function parseRect(v: unknown): [number, number, number, number] | null {
	const parts = String(v ?? "")
		.split(",")
		.map((x) => parseInt(x, 10));
	if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
	const [x, y, w, h] = parts;
	if (w <= 0 || h <= 0) return null;
	return [x, y, w, h];
}

export function baseNameOf(path: string): string {
	return (path.split(/[\\/]/).pop() ?? path).normalize("NFC");
}

function validPageId(v: unknown): string | null {
	const s = String(v ?? "").trim();
	return s && s !== "0" && s.toLowerCase() !== "none" ? s : null;
}

export function extractLinks(note: NoteLike): NoteLink[] {
	const ownId = String(note.header?.FILE_ID ?? "");
	const out: NoteLink[] = [];
	for (const [key, list] of Object.entries(note.links ?? {})) {
		const page = parseInt(key.slice(0, 4), 10);
		if (!Number.isFinite(page) || page < 1) continue;
		for (const l of list) {
			const rect = parseRect(l.LINKRECT) ?? parseRect(l.LINKRECTORI);
			if (!rect) continue;
			const decoded = l.LINKFILE ? decodeBase64Utf8(String(l.LINKFILE)) : "";
			const fileId = String(l.LINKFILEID ?? "");
			const pageId = validPageId(l.PAGEID);
			let target: LinkTarget;
			if (/^https?:\/\//i.test(decoded)) {
				target = { kind: "url", url: decoded };
			} else if (/\.note$/i.test(decoded) || (!decoded && (fileId === ownId || pageId))) {
				const sameNote = (!!ownId && fileId === ownId) || (!decoded && !!pageId);
				target = { kind: "note", devicePath: decoded, fileId, pageId, sameNote };
			} else if (decoded) {
				target = { kind: "file", devicePath: decoded };
			} else {
				continue;
			}
			const label =
				target.kind === "url" ? target.url : target.kind === "note" && target.sameNote ? "" : baseNameOf(decoded).replace(/\.note$/i, "");
			out.push({ page, rect, target, label });
		}
	}
	return out;
}

/** The part of a device path below the Supernote root folder, e.g. "Note/Folder/A.note" -> "Folder/A.note". */
export function deviceTail(devicePath: string): string {
	const p = devicePath.normalize("NFC").replace(/\\/g, "/");
	const m = /\/(?:Note|Document|EXPORT|MyStyle)\/(.+)$/i.exec(p);
	return m ? m[1] : baseNameOf(p);
}

/**
 * Picks the candidate path that best matches a device path: the longest matching path suffix wins,
 * falling back to the same file name.
 */
export function matchByDevicePath<T extends { path: string }>(devicePath: string, candidates: T[]): T | null {
	const tail = deviceTail(devicePath).toLowerCase();
	const tailParts = tail.split("/");
	const name = tailParts[tailParts.length - 1];
	let best: T | null = null;
	let bestScore = 0;
	for (const c of candidates) {
		const parts = c.path.normalize("NFC").replace(/\\/g, "/").toLowerCase().split("/");
		if (parts[parts.length - 1] !== name) continue;
		// count matching trailing path segments
		let score = 1;
		while (
			score < tailParts.length &&
			score < parts.length &&
			parts[parts.length - 1 - score] === tailParts[tailParts.length - 1 - score]
		)
			score++;
		if (score > bestScore) {
			best = c;
			bestScore = score;
		}
	}
	return best;
}

/** 1-indexed page whose PAGEID matches, or null. */
export function pageForId(pages: Array<{ PAGEID?: unknown }>, pageId: string | null): number | null {
	if (!pageId) return null;
	const i = pages.findIndex((p) => String(p.PAGEID ?? "") === pageId);
	return i >= 0 ? i + 1 : null;
}
