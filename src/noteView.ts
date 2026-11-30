import { FileView, ItemView, Notice, Platform, TFile, ViewStateResult, WorkspaceLeaf, setIcon, App, FuzzySuggestModal } from "obsidian";
import type { SupernoteX } from "supernote-typescript";
import { parseNote, renderPage, flattenWhite, toPng } from "./render";
import { t } from "./i18n";
import { readLocalFile } from "./importModal";
import type SuperLinkPlugin from "./main";

export const VIEW_TYPE_SUPERLINK = "superlink-note-view";

export type NoteSource = { kind: "vault" | "fs"; path: string };

/** Shared page viewer UI used by both the standalone view and the file view. */
class NoteViewer {
	private note: SupernoteX | null = null;
	private page = 1;
	private urls = new Map<number, string>();
	private showText = false;
	private fit = true;
	private imgEl!: HTMLImageElement;
	private pageLabel!: HTMLElement;
	private textEl!: HTMLElement;
	private statusEl!: HTMLElement;
	private renderToken = 0;

	constructor(private root: HTMLElement) {}

	build(): void {
		this.root.empty();
		this.root.addClass("superlink-viewer");
		const bar = this.root.createDiv("superlink-viewer-bar");
		const btn = (icon: string, label: string, fn: () => void) => {
			const b = bar.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
			setIcon(b, icon);
			b.onclick = fn;
			return b;
		};
		btn("chevron-left", t().prev, () => this.go(this.page - 1));
		this.pageLabel = bar.createSpan({ cls: "superlink-page-label" });
		btn("chevron-right", t().next, () => this.go(this.page + 1));
		bar.createDiv({ cls: "superlink-spacer" });
		btn("maximize-2", t().fitWidth, () => {
			this.fit = !this.fit;
			this.imgEl.toggleClass("superlink-fit", this.fit);
		});
		btn("type", t().showText, () => {
			this.showText = !this.showText;
			this.updateText();
		});
		btn("copy", t().copyText, () => {
			const text = this.currentText();
			if (text) void navigator.clipboard.writeText(text).then(() => new Notice(t().copied));
			else new Notice(t().noText);
		});

		this.statusEl = this.root.createDiv({ cls: "superlink-status" });
		const scroller = this.root.createDiv("superlink-page-scroller");
		this.imgEl = scroller.createEl("img", { cls: "superlink-page superlink-fit" });
		this.textEl = this.root.createEl("pre", { cls: "superlink-text" });
		this.textEl.hide();

		this.root.tabIndex = 0;
		this.root.addEventListener("keydown", (e) => {
			if (e.key === "ArrowRight" || e.key === "PageDown") this.go(this.page + 1);
			if (e.key === "ArrowLeft" || e.key === "PageUp") this.go(this.page - 1);
		});
	}

	async load(bytes: Uint8Array, startPage = 1): Promise<void> {
		this.clearUrls();
		this.note = parseNote(bytes);
		this.page = Math.min(Math.max(1, startPage), this.note.pages.length || 1);
		await this.go(this.page);
	}

	get currentPage(): number {
		return this.page;
	}

	private currentText(): string {
		const p = this.note?.pages[this.page - 1] as { text?: string } | undefined;
		return (p?.text ?? "").trim();
	}

	private updateText(): void {
		if (!this.showText) {
			this.textEl.hide();
			return;
		}
		this.textEl.show();
		this.textEl.setText(this.currentText() || t().noText);
	}

	async go(page: number): Promise<void> {
		if (!this.note) return;
		const n = this.note.pages.length;
		if (page < 1 || page > n) return;
		this.page = page;
		this.pageLabel.setText(t().pageOf(page, n));
		this.updateText();
		const token = ++this.renderToken;
		let url = this.urls.get(page);
		if (!url) {
			this.statusEl.setText(t().rendering);
			// yield so the status shows before the (synchronous-heavy) render
			await new Promise((r) => setTimeout(r, 10));
			const png = toPng(flattenWhite(await renderPage(this.note, page)));
			url = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
			this.urls.set(page, url);
		}
		if (token !== this.renderToken) return;
		this.statusEl.setText("");
		this.imgEl.src = url;
	}

	private clearUrls(): void {
		for (const u of this.urls.values()) URL.revokeObjectURL(u);
		this.urls.clear();
	}

	destroy(): void {
		this.clearUrls();
		this.note = null;
	}
}

/** Standalone view: opens vault or external (desktop) .note files. */
export class SuperLinkNoteView extends ItemView {
	private viewer: NoteViewer;
	private source: NoteSource | null = null;

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
		this.viewer = new NoteViewer(this.contentEl);
		this.viewer.build();
	}

	getViewType(): string {
		return VIEW_TYPE_SUPERLINK;
	}
	getDisplayText(): string {
		return this.source ? this.source.path.split("/").pop()!.replace(/\.note$/i, "") : t().viewerTitle;
	}
	getIcon(): string {
		return "notebook-pen";
	}

	getState(): Record<string, unknown> {
		return { source: this.source, page: this.viewer.currentPage };
	}

	async setState(state: { source?: NoteSource; page?: number }, result: ViewStateResult): Promise<void> {
		if (state?.source) {
			this.source = state.source;
			try {
				const bytes =
					state.source.kind === "vault"
						? await this.readVault(state.source.path)
						: readLocalFile(state.source.path);
				await this.viewer.load(bytes, state.page ?? 1);
			} catch (e) {
				new Notice(`SuperLink: ${(e as Error).message}`);
			}
			// refresh tab title
			(this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
		}
		await super.setState(state, result);
	}

	private async readVault(path: string): Promise<Uint8Array> {
		const f = this.app.vault.getAbstractFileByPath(path);
		if (!(f instanceof TFile)) throw new Error(`${path} not found`);
		return new Uint8Array(await this.app.vault.readBinary(f));
	}

	async onClose(): Promise<void> {
		this.viewer.destroy();
	}
}

/** File view used when the user enables opening .note files directly. */
export const VIEW_TYPE_SUPERLINK_FILE = "superlink-note-file";
export class SuperLinkNoteFileView extends FileView {
	private viewer: NoteViewer;
	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
		this.viewer = new NoteViewer(this.contentEl);
		this.viewer.build();
	}
	getViewType(): string {
		return VIEW_TYPE_SUPERLINK_FILE;
	}
	getIcon(): string {
		return "notebook-pen";
	}
	canAcceptExtension(ext: string): boolean {
		return ext === "note";
	}
	async onLoadFile(file: TFile): Promise<void> {
		await this.viewer.load(new Uint8Array(await this.app.vault.readBinary(file)));
	}
	async onUnloadFile(): Promise<void> {
		this.viewer.destroy();
	}
}

// ---------- picking a note

interface NoteItem {
	source: NoteSource;
	label: string;
}

function listLocalNotes(root: string): NoteItem[] {
	const out: NoteItem[] = [];
	if (!root || !Platform.isDesktopApp) return out;
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require("fs") as typeof import("fs");
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const nodePath = require("path") as typeof import("path");
	const walk = (dir: string, depth: number) => {
		if (depth > 6 || out.length > 5000) return;
		let entries: import("fs").Dirent[] = [];
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const e of entries) {
			if (e.name.startsWith(".")) continue;
			const full = nodePath.join(dir, e.name);
			if (e.isDirectory()) walk(full, depth + 1);
			else if (/\.note$/i.test(e.name))
				out.push({ source: { kind: "fs", path: full }, label: nodePath.relative(root, full).normalize("NFC") });
		}
	};
	walk(root, 0);
	return out;
}

export class NotePickerModal extends FuzzySuggestModal<NoteItem> {
	constructor(app: App, private items: NoteItem[], private onPick: (i: NoteItem) => void) {
		super(app);
		this.setPlaceholder(t().pickNote);
	}
	getItems(): NoteItem[] {
		return this.items;
	}
	getItemText(i: NoteItem): string {
		return i.label;
	}
	renderSuggestion(match: { item: NoteItem }, el: HTMLElement): void {
		el.createSpan({ text: match.item.label });
		el.createSpan({
			text: match.item.source.kind === "vault" ? t().vaultBadge : t().folderBadge,
			cls: "superlink-badge",
		});
	}
	onChooseItem(i: NoteItem): void {
		this.onPick(i);
	}
}

export function collectNotes(plugin: SuperLinkPlugin): NoteItem[] {
	const vaultNotes: NoteItem[] = plugin.app.vault
		.getFiles()
		.filter((f) => f.extension.toLowerCase() === "note")
		.map((f) => ({ source: { kind: "vault", path: f.path }, label: f.path }));
	return [...vaultNotes, ...listLocalNotes(plugin.settings.noteFolder)];
}
