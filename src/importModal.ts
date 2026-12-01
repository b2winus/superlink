import { App, Modal, Notice, Platform, Setting, ButtonComponent } from "obsidian";
import type SuperLinkPlugin from "./main";
import { Backup, Book, parseSnbak } from "./snbak";
import { Importer } from "./importer";
import { t } from "./i18n";
import { findBackups } from "./supernoteFolder";
import { moment } from "obsidian";

/** Reads a file by absolute path (desktop only). */
export function readLocalFile(path: string): Uint8Array {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require("fs") as typeof import("fs");
	return new Uint8Array(fs.readFileSync(path));
}

function pathOfPickedFile(file: File): string {
	try {
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const electron = require("electron");
		const p = electron?.webUtils?.getPathForFile?.(file);
		if (p) return p;
	} catch {
		/* not desktop */
	}
	return (file as File & { path?: string }).path ?? "";
}

export class ImportModal extends Modal {
	private backup: Backup | null = null;
	private importer: Importer;
	private rows: { book: Book; newCount: number; checked: boolean; rowEl: HTMLElement; box: HTMLInputElement }[] = [];
	private listEl!: HTMLElement;
	private importBtn: ButtonComponent | null = null;

	constructor(app: App, private plugin: SuperLinkPlugin, private initialBytes?: Uint8Array) {
		super(app);
		this.importer = new Importer(app, plugin.settings, plugin.formatOptions());
	}

	onOpen(): void {
		this.modalEl.addClass("superlink-import-modal");
		this.titleEl.setText(t().importTitle);
		if (this.initialBytes) void this.load(this.initialBytes);
		else this.renderPicker();
	}

	private renderPicker(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl("p", { text: t().howToBackup, cls: "setting-item-description" });

		// backups found in the Supernote folder / vault, newest first
		const found = findBackups(this.app, this.plugin.settings);
		if (found.length) {
			contentEl.createEl("h6", { text: t().foundBackups });
			const list = contentEl.createDiv("superlink-backup-list");
			for (const b of found.slice(0, 8)) {
				const row = list.createDiv("superlink-backup-row");
				const info = row.createDiv("superlink-book-info");
				info.createDiv({ text: b.name, cls: "superlink-book-title" });
				info.createDiv({
					text: `${moment(b.mtime).format("YYYY-MM-DD HH:mm")} · ${b.kind === "vault" ? b.path : t().folderBadge}`,
					cls: "superlink-book-sub",
				});
				const btn = row.createEl("button", { text: t().useThisBackup });
				if (b === found[0]) btn.addClass("mod-cta");
				btn.onclick = async () => {
					try {
						await this.load(await b.read());
					} catch (e) {
						new Notice(`${t().errorRead}: ${(e as Error).message}`);
					}
				};
			}
		} else {
			contentEl.createEl("p", { text: t().noBackupsFound, cls: "setting-item-description" });
		}

		// any file via the system picker. iOS/Android grey out unknown extensions when `accept`
		// is set, so only filter on desktop.
		const input = contentEl.createEl("input", { attr: { type: "file" } });
		if (Platform.isDesktopApp) input.setAttr("accept", ".snbak,.zip");
		input.style.display = "none";
		input.addEventListener("change", async () => {
			const file = input.files?.[0];
			if (!file) return;
			const path = pathOfPickedFile(file);
			if (path && Platform.isDesktopApp) {
				this.plugin.settings.backupPath = path;
				await this.plugin.saveSettings();
			}
			await this.load(new Uint8Array(await file.arrayBuffer()));
		});
		new Setting(contentEl)
			.setDesc(t().pickAnyFile)
			.addButton((b) => b.setButtonText(t().chooseFile).onClick(() => input.click()));
	}

	private async load(bytes: Uint8Array): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl("p", { text: t().reading });
		try {
			this.backup = parseSnbak(bytes, { mergeDuplicates: this.plugin.settings.mergeDuplicates });
		} catch (e) {
			new Notice(`${t().errorRead}: ${(e as Error).message}`);
			this.renderPicker();
			return;
		}
		this.importer.buildIndex();
		this.rows = [];
		for (const book of this.backup.books) {
			const newCount = await this.importer.countNew(book);
			this.rows.push({ book, newCount, checked: newCount > 0, rowEl: null!, box: null! });
		}
		this.renderList();
	}

	private renderList(): void {
		const { contentEl } = this;
		const backup = this.backup!;
		contentEl.empty();
		contentEl.createEl("p", { text: t().summary(backup.highlightCount, backup.books.length, backup.rawCount), cls: "superlink-summary" });

		const bar = contentEl.createDiv("superlink-toolbar");
		const filter = bar.createEl("input", { attr: { type: "search", placeholder: t().filterPlaceholder } });
		const mk = (label: string, fn: (r: (typeof this.rows)[number]) => boolean) => {
			const b = bar.createEl("button", { text: label });
			b.onclick = () => {
				for (const r of this.rows) if (r.rowEl.style.display !== "none") r.checked = fn(r);
				this.sync();
			};
		};
		mk(t().selectAll, () => true);
		mk(t().selectNone, () => false);
		mk(t().selectNew, (r) => r.newCount > 0);
		filter.addEventListener("input", () => {
			const q = filter.value.trim().toLowerCase();
			for (const r of this.rows) r.rowEl.style.display = !q || r.book.title.toLowerCase().includes(q) ? "" : "none";
		});

		this.listEl = contentEl.createDiv("superlink-book-list");
		for (const r of this.rows) {
			const row = this.listEl.createEl("label", { cls: "superlink-book-row" });
			const box = row.createEl("input", { attr: { type: "checkbox" } });
			box.checked = r.checked;
			box.onchange = () => {
				r.checked = box.checked;
				this.sync();
			};
			const info = row.createDiv("superlink-book-info");
			info.createDiv({ text: r.book.title, cls: "superlink-book-title" });
			const sub = info.createDiv({ cls: "superlink-book-sub" });
			sub.createSpan({ text: `${r.book.extension.toUpperCase()} · ${r.book.highlights.length}` });
			sub.createSpan({ text: t().newCount(r.newCount), cls: r.newCount ? "superlink-new" : "superlink-uptodate" });
			r.rowEl = row;
			r.box = box;
		}

		new Setting(contentEl).addButton((b) => {
			this.importBtn = b;
			b.setCta().onClick(() => void this.run());
		});
		this.sync();
	}

	private sync(): void {
		let n = 0;
		for (const r of this.rows) {
			r.box.checked = r.checked;
			if (r.checked) n++;
		}
		this.importBtn?.setButtonText(t().importButton(n)).setDisabled(n === 0);
	}

	private async run(): Promise<void> {
		const books = this.rows.filter((r) => r.checked).map((r) => r.book);
		if (!books.length || !this.backup) return;
		this.importBtn?.setDisabled(true);
		const notice = new Notice(t().importing(0, books.length), 0);
		try {
			const res = await this.importer.importBooks(books, this.backup, (i, n) => {
				notice.setMessage(t().importing(i, n));
				this.importBtn?.setButtonText(t().importing(i, n));
			});
			notice.hide();
			new Notice(t().done(res.created, res.updated, res.added), 8000);
			if (res.ocrFailures) new Notice(t().ocrFailed(res.ocrFailures, res.ocrError ?? ""), 15000);
			this.close();
		} catch (e) {
			notice.hide();
			console.error(e);
			new Notice(`SuperLink: ${(e as Error).message}`);
			this.importBtn?.setDisabled(false);
		}
	}

	onClose(): void {
		this.contentEl.empty();
		this.backup = null;
	}
}
