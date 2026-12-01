import { App, TFile, normalizePath } from "obsidian";
import { formatTime } from "./util";
import type { Backup, Book, Highlight } from "./snbak";
import { alreadyImported, existingIds, FormatOptions, renderBookHeader, renderHighlight } from "./format";
import { candidateFrom, findHub, HubMatch, LEGACY_HUB_HEADINGS, NoteCandidate } from "./hub";
import { appendToSubsection, type SectionSpec } from "./highlightsSection";
import { BookMeta, isbnFromFileName, readEpubMeta } from "./bookMeta";
import { matchByDevicePath } from "./links";
import { supernoteRoot } from "./supernoteFolder";
import { node, type DirEntry } from "./node";
import { renderHandwrite } from "./render";
import { recognize } from "./ocr";
import type { SuperLinkSettings } from "./settings";
import { bookdropApi } from "./bookdrop";

/** Where a book's highlights go. */
export type Destination =
	| { kind: "hub"; file: TFile; how: HubMatch["how"] | "manual" }
	| { kind: "superlink"; file: TFile | null }
	| { kind: "skip" };

export interface BookPlan {
	meta: BookMeta | null;
	dest: Destination;
	suggestions: NoteCandidate<TFile>[];
	newCount: number;
}

export interface ImportResult {
	created: number;
	updated: number;
	added: number;
	/** books whose highlights went into a book (Bookdrop) note */
	intoBookNotes: number;
	/** Handwritten comments that could not be read by OCR (kept as images instead). */
	ocrFailures: number;
	ocrError?: string;
}

const ILLEGAL = /[\\/:*?"<>|#^[\]]/g;

export function safeFileName(name: string): string {
	return name.replace(ILLEGAL, " ").replace(/\s{2,}/g, " ").trim().slice(0, 150) || "Untitled";
}

export class Importer {
	/** book key -> stand-alone SuperLink note */
	private legacy = new Map<string, TFile>();
	private candidates: NoteCandidate<TFile>[] = [];
	private bookFiles: { path: string; read: () => Promise<Uint8Array> }[] | null = null;

	constructor(private app: App, private settings: SuperLinkSettings, private fmt: FormatOptions) {}

	/** Scans the vault for book notes (Bookdrop) and SuperLink notes. */
	buildIndex(): void {
		this.legacy.clear();
		this.candidates = [];
		for (const f of this.app.vault.getMarkdownFiles()) {
			const fm: Record<string, unknown> | undefined = this.app.metadataCache.getFileCache(f)?.frontmatter;
			const c = candidateFrom(f, f.path, fm);
			if (!c) continue;
			this.candidates.push(c);
			if (c.isSuperlinkNote) this.legacy.set(c.superlinkKey, f);
		}
	}

	/**
	 * Asks Bookdrop to make the book note (ISBN lookup, or its search window with the title filled in).
	 * Returns null when Bookdrop isn't available or the user cancels. The new note joins the index.
	 */
	async createBookNote(book: Book, meta: BookMeta | null): Promise<TFile | null> {
		const api = bookdropApi(this.app);
		if (!api) return null;
		const file = await api.createBookNote({
			isbn: meta?.isbn || isbnFromFileName(book.fileName) || undefined,
			calibreUuid: meta?.calibreUuid || undefined,
			title: meta?.title || book.title,
			author: meta?.authors[0],
		});
		if (!file) return null;
		// the metadata cache may not have the new note's frontmatter yet; index it as a book note anyway
		if (!this.candidates.some((c) => c.file === file)) {
			this.candidates.push({
				file,
				path: file.path,
				title: meta?.title || book.title,
				authors: meta?.authors ?? [],
				isbn: meta?.isbn ?? "",
				calibreUuid: meta?.calibreUuid ?? "",
				superlinkKey: "",
				isSuperlinkNote: false,
				isBookNote: true,
			});
		}
		return file;
	}

	/** Whether Bookdrop can create book notes for SuperLink. */
	canCreateBookNotes(): boolean {
		return bookdropApi(this.app) !== null;
	}

	/** Book notes the user can pick from, Bookdrop notes first. */
	bookNotes(): NoteCandidate<TFile>[] {
		return this.candidates.filter((c) => c.isBookNote);
	}

	/** EPUB/PDF files in the Supernote folder (or the vault), for reading book metadata. */
	private listBookFiles(): { path: string; read: () => Promise<Uint8Array> }[] {
		if (this.bookFiles) return this.bookFiles;
		const out: { path: string; read: () => Promise<Uint8Array> }[] = [];
		for (const f of this.app.vault.getFiles()) {
			if (f.extension.toLowerCase() === "epub")
				out.push({ path: f.path, read: async () => new Uint8Array(await this.app.vault.readBinary(f)) });
		}
		const root = supernoteRoot(this.settings);
		const n = node();
		if (root?.kind === "fs" && n) {
			const { fs, path: nodePath } = n;
			const walk = (dir: string, depth: number) => {
				if (depth > 8 || out.length > 20000) return;
				let entries: DirEntry[];
				try {
					entries = fs.readdirSync(dir, { withFileTypes: true });
				} catch {
					return;
				}
				for (const e of entries) {
					if (e.name.startsWith(".")) continue;
					const full = nodePath.join(dir, e.name);
					if (e.isDirectory()) walk(full, depth + 1);
					else if (/\.epub$/i.test(e.name)) out.push({ path: full, read: async () => new Uint8Array(fs.readFileSync(full)) });
				}
			};
			walk(root.path, 0);
		}
		this.bookFiles = out;
		return out;
	}

	/** Reads ISBN / Calibre uuid / authors from the book's EPUB on the Supernote, if it can be found. */
	async bookMeta(book: Book): Promise<BookMeta | null> {
		if (book.extension !== "epub") return null;
		const hit = matchByDevicePath(book.latestPath, this.listBookFiles());
		if (!hit) return null;
		try {
			return readEpubMeta(await hit.read());
		} catch {
			return null;
		}
	}

	/** Decides where a book's highlights go and how many are new there. */
	async plan(book: Book): Promise<BookPlan> {
		const meta = await this.bookMeta(book);
		let dest: Destination;
		let suggestions: NoteCandidate<TFile>[] = [];
		if (this.settings.writeTo === "bookNote") {
			const found = findHub(book.key, book.title, meta, isbnFromFileName(book.fileName), this.candidates);
			suggestions = found.suggestions;
			dest = found.match
				? { kind: "hub", file: found.match.candidate.file, how: found.match.how }
				: { kind: "superlink", file: this.legacy.get(book.key) ?? null };
		} else {
			dest = { kind: "superlink", file: this.legacy.get(book.key) ?? null };
		}
		return { meta, dest, suggestions, newCount: await this.countNew(book, dest) };
	}

	async countNew(book: Book, dest: Destination): Promise<number> {
		if (dest.kind === "skip") return 0;
		const f = dest.file;
		const ids = f ? existingIds(await this.app.vault.cachedRead(f)) : new Set<string>();
		return book.highlights.filter((h) => !alreadyImported(h, ids)).length;
	}

	private async ensureFolder(path: string): Promise<void> {
		const parts = normalizePath(path).split("/");
		let cur = "";
		for (const p of parts) {
			cur = cur ? `${cur}/${p}` : p;
			if (!this.app.vault.getAbstractFileByPath(cur)) {
				try {
					await this.app.vault.createFolder(cur);
				} catch {
					/* created concurrently */
				}
			}
		}
	}

	private ocrFailures = 0;
	private ocrError: string | undefined;
	/** Set after the first engine error (no API key, not macOS…) so we don't retry for every comment. */
	private ocrBroken = false;

	private async saveImage(name: string, png: Uint8Array): Promise<string> {
		const path = normalizePath(`${this.settings.attachmentsFolder}/${name}`);
		if (!this.app.vault.getAbstractFileByPath(path)) {
			await this.ensureFolder(this.settings.attachmentsFolder);
			await this.app.vault.createBinary(path, png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer);
		}
		return `![[${name}]]`;
	}

	/** Returns the image embed and/or OCR text for a handwritten comment, per settings. */
	private async handwritingFor(h: Highlight, backup: Backup): Promise<{ image: string; text: string }> {
		if (!h.handwriteName) return { image: "", text: "" };
		const mode = this.settings.handwritingMode;
		const name = `superlink-${h.handwriteName.replace(/\.mark$/i, "")}.png`;
		const existing = normalizePath(`${this.settings.attachmentsFolder}/${name}`);
		const wantImage = mode === "image" || mode === "both";
		const wantText = mode === "text" || mode === "both";
		if (!wantText && this.app.vault.getAbstractFileByPath(existing)) return { image: `![[${name}]]`, text: "" };

		const bytes = backup.getHandwrite(h.handwriteName);
		if (!bytes) return { image: "", text: "" };
		let png: Uint8Array | null;
		try {
			png = await renderHandwrite(bytes);
		} catch (e) {
			console.warn("SuperLink: could not render handwriting", h.handwriteName, e);
			return { image: "", text: "" };
		}
		if (!png) return { image: "", text: "" }; // blank comment

		let text = "";
		if (wantText && !this.ocrBroken) {
			try {
				text = await recognize(png, {
					engine: this.settings.ocrEngine,
					languages: this.settings.ocrLanguages,
					claudeApiKey: this.settings.claudeApiKey,
					claudeModel: this.settings.claudeModel,
				});
			} catch (e) {
				this.ocrError = (e as Error).message;
				this.ocrBroken = true;
				console.warn("SuperLink: OCR failed; keeping images for the rest of this import", e);
			}
		}
		if (wantText && !text) this.ocrFailures++;
		// keep the image when asked to, or as a fallback when OCR produced nothing
		const image = wantImage || !text ? await this.saveImage(name, png) : "";
		return { image, text };
	}

	private uniquePath(title: string): string {
		const folder = normalizePath(this.settings.highlightsFolder);
		const base = safeFileName(title);
		let path = `${folder}/${base}.md`;
		let i = 2;
		while (this.app.vault.getAbstractFileByPath(path)) path = `${folder}/${base} (${i++}).md`;
		return path;
	}

	/** "## Highlights" › "### Supernote" in book notes; older SuperLink sections move into it. */
	private hubSpec(): SectionSpec {
		return {
			top: this.settings.hubHeading.trim() || this.fmt.hubHeadingDefault,
			sub: this.settings.hubSubheading.trim() || "Supernote",
			legacy: LEGACY_HUB_HEADINGS,
			before: ["메모", "Notes", "Memo"],
		};
	}

	/** Imports one book into its destination. */
	async importBook(
		book: Book,
		backup: Backup,
		dest: Destination,
		meta: BookMeta | null,
	): Promise<{ added: number; created: boolean; hub: boolean }> {
		if (dest.kind === "skip") return { added: 0, created: false, hub: false };
		const target = dest.file;
		const ids = target ? existingIds(await this.app.vault.read(target)) : new Set<string>();
		const fresh = book.highlights.filter((h) => !alreadyImported(h, ids));
		if (!fresh.length) {
			if (dest.kind === "hub") await this.linkHub(dest.file, book, meta, null);
			return { added: 0, created: false, hub: dest.kind === "hub" };
		}

		const blocks: string[] = [];
		for (const h of fresh) {
			const hw = await this.handwritingFor(h, backup);
			blocks.push(renderHighlight(h, hw.image, this.fmt, hw.text));
		}
		const body = blocks.join("\n\n");
		const today = formatTime(undefined, "YYYY-MM-DD");

		if (dest.kind === "hub") {
			const spec = this.hubSpec();
			await this.app.vault.process(dest.file, (content) => appendToSubsection(content, spec, body));
			await this.linkHub(dest.file, book, meta, fresh.length);
			// Bookdrop: a "to read" book with new Highlights becomes "reading" (Bookdrop's own setting decides).
			try {
				await bookdropApi(this.app)?.markReading(dest.file);
			} catch (e) {
				console.warn("SuperLink: Bookdrop could not update the reading status", e);
			}
			return { added: fresh.length, created: false, hub: true };
		}

		if (target) {
			await this.app.vault.process(target, (content) => content.replace(/\s*$/, "") + "\n\n" + body + "\n");
			await this.app.fileManager.processFrontMatter(target, (fm: Record<string, unknown>) => {
				fm["highlights"] = (typeof fm["highlights"] === "number" ? fm["highlights"] : 0) + fresh.length;
				fm["last_imported"] = today;
				fm["source_path"] = book.latestPath;
			});
			return { added: fresh.length, created: false, hub: false };
		}

		const title = this.settings.cleanTitles ? meta?.title || book.title : book.fileName.replace(/\.[^.]+$/, "");
		await this.ensureFolder(this.settings.highlightsFolder);
		const header = renderBookHeader({ ...book, title }, fresh.length, today, meta);
		const file = await this.app.vault.create(this.uniquePath(title), header + "\n" + body + "\n");
		this.legacy.set(book.key, file);
		return { added: fresh.length, created: true, hub: false };
	}

	/**
	 * Marks a book note as this book's hub. Only SuperLink's own keys are written, plus calibre_uuid
	 * when the note has none (so ExCalibre can find the same note later).
	 */
	private async linkHub(file: TFile, book: Book, meta: BookMeta | null, added: number | null): Promise<void> {
		await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
			fm["superlink_book"] = book.key;
			if (added !== null) {
				const prev = typeof fm["highlights_supernote"] === "number" ? fm["highlights_supernote"] : 0;
				fm["highlights_supernote"] = prev + added;
			}
			if (meta?.calibreUuid && !fm["calibre_uuid"]) fm["calibre_uuid"] = meta.calibreUuid;
		});
	}

	async importBooks(
		items: { book: Book; dest: Destination; meta: BookMeta | null }[],
		backup: Backup,
		onProgress?: (i: number, n: number) => void,
	): Promise<ImportResult> {
		const result: ImportResult = { created: 0, updated: 0, added: 0, intoBookNotes: 0, ocrFailures: 0 };
		this.ocrFailures = 0;
		this.ocrError = undefined;
		this.ocrBroken = false;
		for (let i = 0; i < items.length; i++) {
			onProgress?.(i + 1, items.length);
			const { book, dest, meta } = items[i];
			const r = await this.importBook(book, backup, dest, meta);
			result.added += r.added;
			if (r.created) result.created++;
			else if (r.added) result.updated++;
			if (r.hub && r.added) result.intoBookNotes++;
		}
		result.ocrFailures = this.ocrFailures;
		result.ocrError = this.ocrError;
		return result;
	}
}
