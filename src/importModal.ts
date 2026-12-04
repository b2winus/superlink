import { App, Modal, Notice, Platform, Setting, ButtonComponent, FuzzySuggestModal, TFile, normalizePath } from "obsidian";
import { ensureFolder } from "./mirror";
import { formatTime } from "./util";
import type SuperLinkPlugin from "./main";
import { Backup, Book, parseSnbak } from "./snbak";
import { BookPlan, Destination, Importer } from "./importer";
import type { NoteCandidate } from "./hub";
import { t } from "./i18n";
import { node } from "./node";
import { findBackups } from "./supernoteFolder";

/** Reads a file by absolute path (desktop only). */
export function readLocalFile(path: string): Uint8Array {
	const n = node();
	if (!n) throw new Error(t().desktopOnlyPath);
	return new Uint8Array(n.fs.readFileSync(path));
}

/** Absolute path of a file picked on desktop (older Electron exposes it as File.path). */
function pathOfPickedFile(file: File): string {
	const p = (file as File & { path?: unknown }).path;
	return typeof p === "string" ? p : "";
}

export class ImportModal extends Modal {
	private backup: Backup | null = null;
	private importer: Importer;
	private rows: {
		book: Book;
		plan: BookPlan;
		checked: boolean;
		rowEl: HTMLElement;
		box: HTMLInputElement;
		destEl: HTMLElement;
		subEl: HTMLElement;
	}[] = [];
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
					text: `${formatTime(b.mtime, "YYYY-MM-DD HH:mm")} · ${b.kind === "vault" ? b.path : t().folderBadge}`,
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
		input.addClass("superlink-hidden");
		input.addEventListener("change", () => {
			const file = input.files?.[0];
			if (!file) return;
			void (async () => {
				const path = pathOfPickedFile(file);
				if (path && Platform.isDesktopApp) {
					this.plugin.settings.backupPath = path;
					await this.plugin.saveSettings();
				}
				const bytes = new Uint8Array(await file.arrayBuffer());
				if (!Platform.isDesktopApp && this.plugin.settings.copyPickedBackups) await this.keepInVault(file.name, bytes);
				await this.load(bytes);
			})();
		});
		new Setting(contentEl)
			.setDesc(t().pickAnyFile)
			.addButton((b) => b.setButtonText(t().chooseFile).onClick(() => input.click()));
	}

	/** iPad/phone: save a backup picked in the Files app into <Supernote folder>/EXPORT, so it's found next time. */
	private async keepInVault(name: string, bytes: Uint8Array): Promise<void> {
		if (!/\.snbak$/i.test(name)) return;
		const folder = normalizePath(`${this.plugin.settings.supernoteVaultFolder || "Supernote"}/EXPORT`);
		const path = normalizePath(`${folder}/${name}`);
		const vault = this.app.vault;
		const existing = vault.getAbstractFileByPath(path);
		if (existing instanceof TFile && existing.stat.size === bytes.byteLength) return; // already there
		try {
			await ensureFolder(this.app, folder);
			const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
			if (existing instanceof TFile) await vault.modifyBinary(existing, data);
			else await vault.createBinary(path, data);
			new Notice(t().copiedToVault(path));
		} catch (e) {
			console.warn("SuperLink: could not keep the backup in the vault", e);
		}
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
		contentEl.empty();
		const status = contentEl.createEl("p", { text: t().planning });
		this.importer.buildIndex();
		this.rows = [];
		const books = this.backup.books;
		for (let i = 0; i < books.length; i++) {
			status.setText(`${t().planning} ${i + 1}/${books.length}`);
			const plan = await this.importer.plan(books[i]);
			this.rows.push({ book: books[i], plan, checked: plan.newCount > 0, rowEl: null!, box: null!, destEl: null!, subEl: null! });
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
				for (const r of this.rows) if (!r.rowEl.hasClass("superlink-hidden")) r.checked = fn(r);
				this.sync();
			};
		};
		mk(t().selectAll, () => true);
		mk(t().selectNone, () => false);
		mk(t().selectNew, (r) => r.plan.newCount > 0);
		filter.addEventListener("input", () => {
			const q = filter.value.trim().toLowerCase();
			for (const r of this.rows) r.rowEl.toggleClass("superlink-hidden", !!q && !r.book.title.toLowerCase().includes(q));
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
			info.createDiv({ text: r.plan.meta?.title || r.book.title, cls: "superlink-book-title" });
			r.subEl = info.createDiv({ cls: "superlink-book-sub" });
			r.destEl = info.createDiv({ cls: "superlink-book-dest" });
			r.rowEl = row;
			r.box = box;
			this.renderRowDetails(r);
		}

		new Setting(contentEl).addButton((b) => {
			this.importBtn = b;
			b.setCta().onClick(() => void this.run());
		});
		this.sync();
	}

	private renderRowDetails(r: (typeof this.rows)[number]): void {
		const sub = r.subEl;
		sub.empty();
		const meta = r.plan.meta;
		const bits = [r.book.extension.toUpperCase(), String(r.book.highlights.length)];
		if (meta?.authors.length) bits.push(meta.authors.join(", "));
		sub.createSpan({ text: bits.join(" · ") });
		sub.createSpan({ text: t().newCount(r.plan.newCount), cls: r.plan.newCount ? "superlink-new" : "superlink-uptodate" });

		const d = r.destEl;
		d.empty();
		const dest = r.plan.dest;
		const how: Record<string, string> = {
			linked: t().howLinked,
			calibre: t().howCalibre,
			isbn: t().howIsbn,
			title: t().howTitle,
			manual: t().howManual,
		};
		const label =
			dest.kind === "hub"
				? t().destHub(dest.file.basename, how[dest.how])
				: dest.kind === "skip"
					? t().destSkip
					: dest.file
						? t().destOldNote(dest.file.basename)
						: t().destNewNote;
		d.createSpan({ text: label, cls: dest.kind === "hub" ? "superlink-dest-hub" : "" });
		const change = d.createEl("a", { text: t().changeDest, cls: "superlink-dest-change" });
		change.onclick = (e) => {
			e.preventDefault();
			e.stopPropagation();
			new BookNotePicker(this.app, this.importer.bookNotes(), this.importer.canCreateBookNotes(), (choice) => void this.setDest(r, choice)).open();
		};
		// no book note yet: Bookdrop (if installed) can make one
		if (dest.kind === "superlink" && this.plugin.settings.writeTo === "bookNote" && this.importer.canCreateBookNotes()) {
			const mk = d.createDiv({ cls: "superlink-dest-suggest" });
			const a = mk.createEl("a", { text: t().createWithBookdrop });
			a.onclick = (e) => {
				e.preventDefault();
				e.stopPropagation();
				void this.setDest(r, "bookdrop");
			};
		}
		// a likely book note found by a partial title match: offer it, never use it silently
		if (dest.kind === "superlink" && r.plan.suggestions.length) {
			const s0 = r.plan.suggestions[0];
			const sug = d.createDiv({ cls: "superlink-dest-suggest" });
			sug.createSpan({ text: t().maybe(s0.file.basename) });
			const use = sug.createEl("a", { text: t().useIt });
			use.onclick = (e) => {
				e.preventDefault();
				e.stopPropagation();
				void this.setDest(r, s0.file);
			};
		}
	}

	private async setDest(r: (typeof this.rows)[number], choice: TFile | "superlink" | "skip" | "bookdrop"): Promise<void> {
		let dest: Destination;
		if (choice === "bookdrop") {
			let file: TFile | null = null;
			try {
				file = await this.importer.createBookNote(r.book, r.plan.meta);
			} catch (e) {
				console.error(e);
				new Notice(`SuperLink: ${(e as Error).message}`);
			}
			if (!file) return; // cancelled in Bookdrop
			dest = { kind: "hub", file, how: "manual" };
		} else if (choice === "skip") dest = { kind: "skip" };
		else if (choice === "superlink") dest = { kind: "superlink", file: null };
		else dest = { kind: "hub", file: choice, how: "manual" };
		r.plan.dest = dest;
		r.plan.newCount = await this.importer.countNew(r.book, dest);
		r.checked = r.plan.newCount > 0;
		this.renderRowDetails(r);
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
		const items = this.rows
			.filter((r) => r.checked)
			.map((r) => ({ book: r.book, dest: r.plan.dest, meta: r.plan.meta }));
		if (!items.length || !this.backup) return;
		this.importBtn?.setDisabled(true);
		const notice = new Notice(t().importing(0, items.length), 0);
		try {
			const res = await this.importer.importBooks(items, this.backup, (i, n) => {
				notice.setMessage(t().importing(i, n));
				this.importBtn?.setButtonText(t().importing(i, n));
			});
			notice.hide();
			new Notice(t().done(res.created, res.updated, res.added) + t().doneHub(res.intoBookNotes), 8000);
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

type PickerItem = { kind: "note"; c: NoteCandidate<TFile> } | { kind: "superlink" } | { kind: "skip" } | { kind: "bookdrop" };

/** Lets the user pick which book note a Supernote book belongs to. */
class BookNotePicker extends FuzzySuggestModal<PickerItem> {
	constructor(
		app: App,
		private notes: NoteCandidate<TFile>[],
		private canCreate: boolean,
		private onPick: (choice: TFile | "superlink" | "skip" | "bookdrop") => void,
	) {
		super(app);
		this.setPlaceholder(t().pickBookNote);
	}
	getItems(): PickerItem[] {
		return [
			...(this.canCreate ? [{ kind: "bookdrop" as const }] : []),
			{ kind: "superlink" },
			{ kind: "skip" },
			...this.notes.map((c) => ({ kind: "note" as const, c })),
		];
	}
	getItemText(i: PickerItem): string {
		if (i.kind === "bookdrop") return t().optBookdropNew;
		if (i.kind === "superlink") return t().optSuperlinkNote;
		if (i.kind === "skip") return t().optSkip;
		return `${i.c.title} ${i.c.authors.join(" ")} ${i.c.path}`;
	}
	renderSuggestion(match: { item: PickerItem }, el: HTMLElement): void {
		const i = match.item;
		if (i.kind !== "note") {
			el.createDiv({ text: this.getItemText(i), cls: "superlink-picker-option" });
			return;
		}
		el.createDiv({ text: i.c.title });
		el.createDiv({ text: [i.c.authors.join(", "), i.c.isbn, i.c.path].filter(Boolean).join(" · "), cls: "superlink-book-sub" });
	}
	onChooseItem(i: PickerItem): void {
		this.onPick(i.kind === "note" ? i.c.file : i.kind);
	}
}
