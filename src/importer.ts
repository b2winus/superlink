import { App, TFile, normalizePath, moment } from "obsidian";
import type { Backup, Book, Highlight } from "./snbak";
import { alreadyImported, existingIds, FormatOptions, renderBookHeader, renderHighlight } from "./format";
import { renderHandwrite } from "./render";
import { recognize } from "./ocr";
import type { SuperLinkSettings } from "./settings";

export interface ImportResult {
	created: number;
	updated: number;
	added: number;
	/** Handwritten comments that could not be read by OCR (kept as images instead). */
	ocrFailures: number;
	ocrError?: string;
}

const ILLEGAL = /[\\/:*?"<>|#^[\]]/g;

export function safeFileName(name: string): string {
	return name.replace(ILLEGAL, " ").replace(/\s{2,}/g, " ").trim().slice(0, 150) || "Untitled";
}

export class Importer {
	/** book key -> existing note */
	private index = new Map<string, TFile>();

	constructor(private app: App, private settings: SuperLinkSettings, private fmt: FormatOptions) {}

	/** Finds existing book notes by their `superlink_book` frontmatter, wherever they were moved/renamed. */
	buildIndex(): void {
		this.index.clear();
		for (const f of this.app.vault.getMarkdownFiles()) {
			const key = this.app.metadataCache.getFileCache(f)?.frontmatter?.["superlink_book"];
			if (typeof key === "string") this.index.set(key, f);
		}
	}

	async existingIdsFor(book: Book): Promise<Set<string>> {
		const f = this.index.get(book.key);
		if (!f) return new Set();
		return existingIds(await this.app.vault.cachedRead(f));
	}

	async countNew(book: Book): Promise<number> {
		const ids = await this.existingIdsFor(book);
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
		let png: Uint8Array | null = null;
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

	/** Imports one book. Returns how many highlights were added and whether the note was new. */
	async importBook(book: Book, backup: Backup): Promise<{ added: number; created: boolean }> {
		const title = this.settings.cleanTitles ? book.title : book.fileName.replace(/\.[^.]+$/, "");
		const existing = this.index.get(book.key);
		const ids = existing ? existingIds(await this.app.vault.read(existing)) : new Set<string>();
		const fresh = book.highlights.filter((h) => !alreadyImported(h, ids));
		if (!fresh.length) return { added: 0, created: false };

		const blocks: string[] = [];
		for (const h of fresh) {
			const hw = await this.handwritingFor(h, backup);
			blocks.push(renderHighlight(h, hw.image, this.fmt, hw.text));
		}
		const body = blocks.join("\n\n");
		const today = moment().format("YYYY-MM-DD");

		if (existing) {
			await this.app.vault.process(existing, (content) => content.replace(/\s*$/, "") + "\n\n" + body + "\n");
			await this.app.fileManager.processFrontMatter(existing, (fm) => {
				fm["highlights"] = ((typeof fm["highlights"] === "number" ? fm["highlights"] : 0) as number) + fresh.length;
				fm["last_imported"] = today;
				fm["source_path"] = book.latestPath;
			});
			return { added: fresh.length, created: false };
		}

		await this.ensureFolder(this.settings.highlightsFolder);
		const header = renderBookHeader({ ...book, title }, fresh.length, today);
		const file = await this.app.vault.create(this.uniquePath(title), header + "\n" + body + "\n");
		this.index.set(book.key, file);
		return { added: fresh.length, created: true };
	}

	async importBooks(books: Book[], backup: Backup, onProgress?: (i: number, n: number) => void): Promise<ImportResult> {
		const result: ImportResult = { created: 0, updated: 0, added: 0, ocrFailures: 0 };
		this.ocrFailures = 0;
		this.ocrError = undefined;
		this.ocrBroken = false;
		for (let i = 0; i < books.length; i++) {
			onProgress?.(i + 1, books.length);
			const r = await this.importBook(books[i], backup);
			result.added += r.added;
			if (r.created) result.created++;
			else if (r.added) result.updated++;
		}
		result.ocrFailures = this.ocrFailures;
		result.ocrError = this.ocrError;
		return result;
	}
}
