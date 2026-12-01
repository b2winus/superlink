import {
	App,
	FileView,
	FuzzySuggestModal,
	ItemView,
	Menu,
	Notice,
	Platform,
	TFile,
	ViewStateResult,
	WorkspaceLeaf,
	setIcon,
} from "obsidian";
import type { SupernoteX } from "supernote-typescript";
import { cropRegion, enqueue, parseNote, renderPageWhite, resizeToWidth, toPng } from "./render";
import { buildToc, TocEntry } from "./toc";
import { extractLinks, NoteLink, pageForId } from "./links";
import { t } from "./i18n";
import { readLocalFile } from "./importModal";
import type SuperLinkPlugin from "./main";
import { inVaultFolder, supernoteRoot } from "./supernoteFolder";

export const VIEW_TYPE_SUPERLINK = "superlink-note-view";
export const VIEW_TYPE_SUPERLINK_FILE = "superlink-note-file";

export type NoteSource = { kind: "vault" | "fs"; path: string };

const THUMB_WIDTH = 180;
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2, 3];

function pngUrl(png: Uint8Array): string {
	return URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
}

export function sourceName(source: NoteSource): string {
	return (source.path.split(/[\\/]/).pop() ?? source.path).replace(/\.note$/i, "").normalize("NFC");
}

export interface ViewerHost {
	getSource(): NoteSource | null;
	followLink(link: NoteLink): void;
	back(): void;
}

/** The page viewer UI, shared by the standalone view and the file view. */
class NoteViewer {
	private links: NoteLink[] = [];
	private wrapEl!: HTMLElement;
	private overlayEl!: HTMLElement;
	private backBtn!: HTMLElement;
	private note: SupernoteX | null = null;
	private toc: TocEntry[] = [];
	private page = 1;
	/** 0 = fit width, otherwise a scale relative to the page's real size */
	private zoom = 0;
	private showSide: boolean;
	private sideTab: "pages" | "toc" = "pages";
	private showText = false;

	private pageUrls = new Map<number, string>();
	private thumbUrls = new Map<number, string>();
	private tocUrls = new Map<number, string>();
	private observer: IntersectionObserver | null = null;
	private renderToken = 0;
	private generation = 0;

	private sideEl!: HTMLElement;
	private sideBodyEl!: HTMLElement;
	private tabPagesBtn!: HTMLElement;
	private tabTocBtn!: HTMLElement;
	private scroller!: HTMLElement;
	private imgEl!: HTMLImageElement;
	private pageLabel!: HTMLElement;
	private zoomLabel!: HTMLElement;
	private textEl!: HTMLElement;
	private statusEl!: HTMLElement;

	constructor(
		private root: HTMLElement,
		private plugin: SuperLinkPlugin,
		private host: ViewerHost,
	) {
		this.showSide = plugin.settings.viewerShowSidebar;
	}

	build(): void {
		const root = this.root;
		root.empty();
		root.addClass("superlink-viewer");
		this.applyTheme();

		const bar = root.createDiv("superlink-viewer-bar");
		const btn = (parent: HTMLElement, icon: string, label: string, fn: (e: MouseEvent) => void) => {
			const b = parent.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
			setIcon(b, icon);
			b.onclick = fn;
			return b;
		};
		this.backBtn = btn(bar, "arrow-left", t().back, () => this.host.back());
		this.backBtn.hide();
		btn(bar, "panel-left", t().toggleSidebar, () => {
			this.showSide = !this.showSide;
			this.sideEl.toggle(this.showSide);
			if (this.showSide) this.renderSide();
		});
		const nav = bar.createDiv("superlink-group");
		btn(nav, "chevron-left", t().prev, () => void this.go(this.page - 1));
		this.pageLabel = nav.createSpan({ cls: "superlink-page-label" });
		btn(nav, "chevron-right", t().next, () => void this.go(this.page + 1));

		const zoom = bar.createDiv("superlink-group");
		btn(zoom, "zoom-out", t().zoomOut, () => this.stepZoom(-1));
		this.zoomLabel = zoom.createSpan({ cls: "superlink-zoom-label", attr: { "aria-label": t().fitWidth } });
		this.zoomLabel.onclick = () => this.setZoom(0);
		btn(zoom, "zoom-in", t().zoomIn, () => this.stepZoom(1));

		bar.createDiv({ cls: "superlink-spacer" });
		btn(bar, "type", t().showText, () => {
			this.showText = !this.showText;
			this.updateText();
		});
		btn(bar, "copy", t().copyText, () => {
			const text = this.currentText();
			if (text) void navigator.clipboard.writeText(text).then(() => new Notice(t().copied));
			else new Notice(t().noText);
		});
		btn(bar, "file-input", t().insertMenu, (e) => this.openInsertMenu(e));

		const body = root.createDiv("superlink-viewer-body");
		this.sideEl = body.createDiv("superlink-side");
		const tabs = this.sideEl.createDiv("superlink-side-tabs");
		this.tabPagesBtn = tabs.createEl("button", { text: t().tabPages });
		this.tabTocBtn = tabs.createEl("button", { text: t().tabToc });
		this.tabPagesBtn.onclick = () => this.setSideTab("pages");
		this.tabTocBtn.onclick = () => this.setSideTab("toc");
		this.sideBodyEl = this.sideEl.createDiv("superlink-side-body");
		this.sideEl.toggle(this.showSide);

		const main = body.createDiv("superlink-main");
		this.statusEl = main.createDiv({ cls: "superlink-status" });
		this.scroller = main.createDiv("superlink-page-scroller");
		this.wrapEl = this.scroller.createDiv("superlink-page-wrap");
		this.wrapEl.style.width = "100%";
		this.imgEl = this.wrapEl.createEl("img", { cls: "superlink-page" });
		this.overlayEl = this.wrapEl.createDiv("superlink-link-layer");
		this.textEl = main.createEl("pre", { cls: "superlink-text" });
		this.textEl.hide();

		this.scroller.addEventListener(
			"wheel",
			(e) => {
				if (!(e.ctrlKey || e.metaKey)) return;
				e.preventDefault();
				this.stepZoom(e.deltaY < 0 ? 1 : -1);
			},
			{ passive: false },
		);
		root.tabIndex = 0;
		root.addEventListener("keydown", (e) => {
			if (e.target instanceof HTMLInputElement) return;
			const mod = e.metaKey || e.ctrlKey;
			if (e.key === "ArrowRight" || e.key === "PageDown") void this.go(this.page + 1);
			else if (e.key === "ArrowLeft" && e.altKey) this.host.back();
			else if (e.key === "ArrowLeft" || e.key === "PageUp") void this.go(this.page - 1);
			else if (mod && (e.key === "=" || e.key === "+")) this.stepZoom(1);
			else if (mod && e.key === "-") this.stepZoom(-1);
			else if (mod && e.key === "0") this.setZoom(0);
			else return;
			e.preventDefault();
		});
		this.updateZoomLabel();
	}

	applyTheme(): void {
		const mode = this.plugin.settings.viewerInvert;
		this.root.toggleClass("superlink-invert-auto", mode === "auto");
		this.root.toggleClass("superlink-invert-on", mode === "on");
	}

	get currentPage(): number {
		return this.page;
	}

	/** 1-indexed page for a Supernote PAGEID in the loaded note. */
	pageForId(pageId: string | null): number | null {
		return this.note ? pageForId(this.note.pages as Array<{ PAGEID?: unknown }>, pageId) : null;
	}

	setCanGoBack(can: boolean): void {
		this.backBtn.toggle(can);
	}

	/** Loads (or reloads) note bytes. Keeps the current page when reloading. */
	async load(bytes: Uint8Array, startPage = 1, reloading = false): Promise<void> {
		this.generation++;
		this.clearUrls();
		this.note = parseNote(bytes);
		this.toc = buildToc(this.note as unknown as Parameters<typeof buildToc>[0]);
		this.links = extractLinks(this.note as unknown as Parameters<typeof extractLinks>[0]);
		const n = this.note.pages.length || 1;
		this.page = Math.min(Math.max(1, startPage), n);
		if (this.showSide) this.renderSide();
		await this.go(this.page, true);
		if (reloading) {
			this.statusEl.setText(t().reloaded);
			window.setTimeout(() => {
				if (this.statusEl.getText() === t().reloaded) this.statusEl.setText("");
			}, 2500);
		}
	}

	// ---------- main page

	private currentText(): string {
		const p = this.note?.pages[this.page - 1] as { text?: string } | undefined;
		return (p?.text ?? "").trim();
	}

	private updateText(): void {
		this.textEl.toggle(this.showText);
		if (this.showText) this.textEl.setText(this.currentText() || t().noText);
	}

	async go(page: number, force = false): Promise<void> {
		const note = this.note;
		if (!note) return;
		const n = note.pages.length;
		if (page < 1 || page > n || (page === this.page && !force)) return;
		this.page = page;
		this.pageLabel.setText(t().pageOf(page, n));
		this.updateText();
		this.highlightSide();
		const token = ++this.renderToken;
		const gen = this.generation;
		let url = this.pageUrls.get(page);
		if (!url) {
			this.statusEl.setText(t().rendering);
			try {
				const img = await enqueue(() => renderPageWhite(note, page));
				if (gen !== this.generation) return;
				url = pngUrl(toPng(img));
				this.pageUrls.set(page, url);
			} catch (e) {
				this.statusEl.setText(`${t().renderFailed}: ${(e as Error).message}`);
				return;
			}
		}
		if (token !== this.renderToken) return;
		this.statusEl.setText("");
		this.imgEl.src = url;
		this.renderLinks();
		this.scroller.scrollTop = 0;
	}

	/** Places a clickable area over every link drawn on the current page. */
	private renderLinks(): void {
		this.overlayEl.empty();
		const note = this.note;
		if (!note) return;
		const W = note.pageWidth;
		const H = note.pageHeight;
		for (const link of this.links) {
			if (link.page !== this.page) continue;
			const [x, y, w, h] = link.rect;
			const a = this.overlayEl.createEl("a", { cls: `superlink-link superlink-link-${link.target.kind}` });
			a.style.left = `${(x / W) * 100}%`;
			a.style.top = `${(y / H) * 100}%`;
			a.style.width = `${(w / W) * 100}%`;
			a.style.height = `${(h / H) * 100}%`;
			a.setAttr("aria-label", this.linkTooltip(link));
			a.onclick = (e) => {
				e.preventDefault();
				this.host.followLink(link);
			};
		}
	}

	private linkTooltip(link: NoteLink): string {
		const target = link.target;
		if (target.kind === "url") return target.url;
		if (target.kind === "note" && target.sameNote) {
			const p = this.pageForId(target.pageId);
			return p ? t().linkToPage(p) : t().linkThisNote;
		}
		return t().linkTo(link.label);
	}

	// ---------- zoom

	private setZoom(z: number): void {
		this.zoom = z;
		this.wrapEl.style.width = z === 0 ? "100%" : `${Math.round((this.note?.pageWidth ?? 1404) * z)}px`;
		this.wrapEl.toggleClass("superlink-zoomed", z !== 0);
		this.updateZoomLabel();
	}

	private stepZoom(dir: 1 | -1): void {
		const pageW = this.note?.pageWidth ?? 1404;
		const current = this.zoom === 0 ? this.wrapEl.clientWidth / pageW || 0.5 : this.zoom;
		const next =
			dir > 0 ? ZOOM_STEPS.find((s) => s > current + 0.01) : [...ZOOM_STEPS].reverse().find((s) => s < current - 0.01);
		if (next) this.setZoom(next);
	}

	private updateZoomLabel(): void {
		this.zoomLabel?.setText(this.zoom === 0 ? t().fitWidth : `${Math.round(this.zoom * 100)}%`);
	}

	// ---------- side panel

	private setSideTab(tab: "pages" | "toc"): void {
		this.sideTab = tab;
		this.renderSide();
	}

	private renderSide(): void {
		this.observer?.disconnect();
		this.sideBodyEl.empty();
		this.tabPagesBtn.toggleClass("is-active", this.sideTab === "pages");
		this.tabTocBtn.toggleClass("is-active", this.sideTab === "toc");
		if (!this.note) return;
		if (this.sideTab === "pages") this.renderThumbs();
		else this.renderToc();
		this.highlightSide();
	}

	private highlightSide(): void {
		if (!this.sideBodyEl) return;
		this.sideBodyEl.querySelectorAll<HTMLElement>("[data-page]").forEach((el) => {
			el.toggleClass("is-current", Number(el.dataset.page) === this.page);
		});
		this.sideBodyEl.querySelector(".superlink-thumb.is-current")?.scrollIntoView({ block: "nearest" });
	}

	private renderThumbs(): void {
		const note = this.note!;
		const gen = this.generation;
		this.observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (!entry.isIntersecting) continue;
					const el = entry.target as HTMLElement;
					this.observer?.unobserve(el);
					const p = Number(el.dataset.page);
					const img = el.querySelector("img")!;
					const cached = this.thumbUrls.get(p);
					if (cached) {
						img.src = cached;
						continue;
					}
					void enqueue(async () => resizeToWidth(await renderPageWhite(note, p), THUMB_WIDTH))
						.then((small) => {
							if (gen !== this.generation) return;
							const url = pngUrl(toPng(small));
							this.thumbUrls.set(p, url);
							img.src = url;
						})
						.catch(() => undefined);
				}
			},
			{ root: this.sideBodyEl, rootMargin: "200px" },
		);
		for (let p = 1; p <= note.pages.length; p++) {
			const el = this.sideBodyEl.createDiv({ cls: "superlink-thumb", attr: { "data-page": String(p) } });
			const img = el.createEl("img");
			img.style.aspectRatio = `${note.pageWidth} / ${note.pageHeight}`;
			el.createDiv({ text: String(p), cls: "superlink-thumb-num" });
			el.onclick = () => void this.go(p);
			this.observer.observe(el);
		}
	}

	private renderToc(): void {
		const note = this.note!;
		if (!this.toc.length) {
			this.sideBodyEl.createDiv({ text: t().tocEmpty, cls: "superlink-toc-empty" });
			return;
		}
		const gen = this.generation;
		const pending = new Map<number, { el: HTMLImageElement; entry: TocEntry; idx: number }[]>();
		this.toc.forEach((entry, idx) => {
			const row = this.sideBodyEl.createDiv({
				cls: `superlink-toc-row superlink-toc-${entry.kind}`,
				attr: { "data-page": String(entry.page) },
			});
			row.style.paddingLeft = `${6 + Math.max(0, entry.level - 1) * 12}px`;
			row.onclick = () => void this.go(entry.page);
			const label = row.createDiv("superlink-toc-label");
			if (entry.kind === "keyword") {
				setIcon(label.createSpan({ cls: "superlink-toc-icon" }), "star");
				label.createSpan({ text: entry.text });
			} else if (entry.rect) {
				const img = label.createEl("img", { cls: "superlink-toc-img" });
				const cached = this.tocUrls.get(idx);
				if (cached) img.src = cached;
				else {
					const list = pending.get(entry.page) ?? [];
					list.push({ el: img, entry, idx });
					pending.set(entry.page, list);
				}
			} else {
				label.createSpan({ text: t().tocTitle });
			}
			row.createSpan({ text: `p.${entry.page}`, cls: "superlink-toc-page" });
		});
		// render each page that has titles once, then crop every title on it
		for (const [page, items] of pending) {
			void enqueue(() => renderPageWhite(note, page))
				.then((img) => {
					if (gen !== this.generation) return;
					for (const { el, entry, idx } of items) {
						const url = pngUrl(toPng(resizeToWidth(cropRegion(img, entry.rect!), 360)));
						this.tocUrls.set(idx, url);
						el.src = url;
					}
				})
				.catch(() => undefined);
		}
	}

	// ---------- insert into a markdown note

	private openInsertMenu(e: MouseEvent): void {
		const menu = new Menu();
		menu.addItem((i) => i.setTitle(t().insertText).setIcon("text").onClick(() => void this.insert("text")));
		menu.addItem((i) => i.setTitle(t().insertImage).setIcon("image").onClick(() => void this.insert("image")));
		menu.addItem((i) => i.setTitle(t().insertBoth).setIcon("layers").onClick(() => void this.insert("both")));
		menu.showAtMouseEvent(e);
	}

	private async insert(what: "text" | "image" | "both"): Promise<void> {
		const note = this.note;
		const source = this.host.getSource();
		if (!note || !source) return;
		const target = this.plugin.lastMarkdownView();
		if (!target) {
			new Notice(t().noTargetNote);
			return;
		}
		const text = this.currentText();
		if (what === "text" && !text) {
			new Notice(t().noText);
			return;
		}
		const parts: string[] = [];
		const name = sourceName(source);
		if (what !== "text") {
			const png = toPng(await enqueue(() => renderPageWhite(note, this.page)));
			const fileName = `${name} p${this.page}.png`.replace(/[\\/:*?"<>|#^[\]]/g, " ");
			const path = await this.plugin.app.fileManager.getAvailablePathForAttachment(fileName, target.file?.path ?? "");
			const file = await this.plugin.app.vault.createBinary(
				path,
				png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer,
			);
			parts.push(`![[${file.name}]]`);
		}
		if (what !== "image" && text) parts.push(text);
		if (this.plugin.settings.insertSourceCaption) {
			const ref = source.kind === "vault" ? `[[${source.path}|${name}]]` : name;
			parts.push(`— ${ref}, p.${this.page}`);
		}
		target.editor.replaceSelection(parts.join("\n\n") + "\n");
		new Notice(t().inserted(target.file?.basename ?? ""));
	}

	// ---------- cleanup

	private clearUrls(): void {
		for (const m of [this.pageUrls, this.thumbUrls, this.tocUrls]) {
			for (const u of m.values()) URL.revokeObjectURL(u);
			m.clear();
		}
	}

	destroy(): void {
		this.generation++;
		this.observer?.disconnect();
		this.clearUrls();
		this.note = null;
	}
}

// ---------- auto refresh

/** Watches a note for changes (vault events, or polling for files outside the vault) and calls `onChange`. */
class NoteWatcher {
	private fsPath: string | null = null;
	private timer: number | null = null;
	private lastMtime = 0;
	private debounceTimer: number | null = null;

	constructor(
		view: ItemView,
		private plugin: SuperLinkPlugin,
		private vaultPath: () => string | null,
		private onChange: () => void,
	) {
		view.registerEvent(
			plugin.app.vault.on("modify", (f) => {
				const p = this.vaultPath();
				if (p && f.path === p) this.debounced();
			}),
		);
	}

	private debounced(): void {
		if (!this.plugin.settings.viewerAutoRefresh) return;
		if (this.debounceTimer) window.clearTimeout(this.debounceTimer);
		this.debounceTimer = window.setTimeout(() => this.onChange(), 800);
	}

	watchFs(path: string | null): void {
		this.stop();
		if (!path || !Platform.isDesktopApp) return;
		this.fsPath = path;
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const fs = require("fs") as typeof import("fs");
		try {
			this.lastMtime = fs.statSync(path).mtimeMs;
		} catch {
			this.lastMtime = 0;
		}
		// polling works reliably with cloud-synced folders (Dropbox, Supernote Partner…)
		this.timer = window.setInterval(() => {
			if (!this.fsPath) return;
			try {
				const m = fs.statSync(this.fsPath).mtimeMs;
				if (m !== this.lastMtime) {
					this.lastMtime = m;
					this.debounced();
				}
			} catch {
				/* file temporarily missing during sync */
			}
		}, 2000);
	}

	stop(): void {
		if (this.timer) window.clearInterval(this.timer);
		if (this.debounceTimer) window.clearTimeout(this.debounceTimer);
		this.timer = null;
		this.fsPath = null;
	}
}

// ---------- views

/** Standalone view: opens vault or external (desktop) .note files. */
export class SuperLinkNoteView extends ItemView {
	private viewer: NoteViewer;
	private source: NoteSource | null = null;
	private watcher: NoteWatcher;
	private history: { source: NoteSource; page: number }[] = [];

	constructor(leaf: WorkspaceLeaf, private plugin: SuperLinkPlugin) {
		super(leaf);
		this.viewer = new NoteViewer(this.contentEl, plugin, {
			getSource: () => this.source,
			followLink: (link) => void this.followLink(link),
			back: () => void this.back(),
		});
		this.viewer.build();
		this.watcher = new NoteWatcher(
			this,
			plugin,
			() => (this.source?.kind === "vault" ? this.source.path : null),
			() => void this.reload(),
		);
	}

	getViewType(): string {
		return VIEW_TYPE_SUPERLINK;
	}
	getDisplayText(): string {
		return this.source ? sourceName(this.source) : t().viewerTitle;
	}
	getIcon(): string {
		return "notebook-pen";
	}

	getState(): Record<string, unknown> {
		return { source: this.source, page: this.viewer.currentPage };
	}

	async setState(
		state: { source?: NoteSource; page?: number; pageId?: string | null; keepHistory?: boolean },
		result: ViewStateResult,
	): Promise<void> {
		if (state?.source) {
			const sameFile = this.source && this.source.kind === state.source.kind && this.source.path === state.source.path;
			if (!state.keepHistory && !sameFile) this.history = [];
			this.source = state.source;
			try {
				await this.viewer.load(await this.read(), state.page ?? 1);
				const byId = this.viewer.pageForId(state.pageId ?? null);
				if (byId) await this.viewer.go(byId);
			} catch (e) {
				new Notice(`SuperLink: ${(e as Error).message}`);
			}
			this.viewer.setCanGoBack(this.history.length > 0);
			this.watcher.watchFs(this.source.kind === "fs" ? this.source.path : null);
			(this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
		}
		await super.setState(state, result);
	}

	private async read(): Promise<Uint8Array> {
		const s = this.source!;
		if (s.kind === "fs") return readLocalFile(s.path);
		const f = this.app.vault.getAbstractFileByPath(s.path);
		if (!(f instanceof TFile)) throw new Error(`${s.path} not found`);
		return new Uint8Array(await this.app.vault.readBinary(f));
	}

	private pushHistory(): void {
		if (!this.source) return;
		this.history.push({ source: this.source, page: this.viewer.currentPage });
		if (this.history.length > 50) this.history.shift();
		this.viewer.setCanGoBack(true);
	}

	async followLink(link: NoteLink): Promise<void> {
		const target = link.target;
		if (target.kind === "note" && target.sameNote) {
			const page = this.viewer.pageForId(target.pageId);
			if (!page) {
				new Notice(t().linkPageMissing);
				return;
			}
			this.pushHistory();
			await this.viewer.go(page);
			return;
		}
		const resolved = this.plugin.resolveLink(link);
		if (resolved.kind === "note") {
			this.pushHistory();
			await this.leaf.setViewState({
				type: VIEW_TYPE_SUPERLINK,
				active: true,
				state: { source: resolved.source, page: 1, pageId: resolved.pageId, keepHistory: true },
			});
		} else {
			this.plugin.openResolved(resolved);
		}
	}

	async back(): Promise<void> {
		const prev = this.history.pop();
		this.viewer.setCanGoBack(this.history.length > 0);
		if (!prev) return;
		if (this.source && prev.source.kind === this.source.kind && prev.source.path === this.source.path) {
			await this.viewer.go(prev.page);
		} else {
			await this.leaf.setViewState({
				type: VIEW_TYPE_SUPERLINK,
				active: true,
				state: { source: prev.source, page: prev.page, keepHistory: true },
			});
		}
	}

	async reload(): Promise<void> {
		if (!this.source) return;
		try {
			await this.viewer.load(await this.read(), this.viewer.currentPage, true);
		} catch (e) {
			console.warn("SuperLink: reload failed", e);
		}
	}

	refreshTheme(): void {
		this.viewer.applyTheme();
	}

	async onClose(): Promise<void> {
		this.watcher.stop();
		this.viewer.destroy();
	}
}

/** File view used when the user enables opening .note files directly. */
export class SuperLinkNoteFileView extends FileView {
	private viewer: NoteViewer;
	private watcher: NoteWatcher;

	private pageHistory: number[] = [];

	constructor(leaf: WorkspaceLeaf, plugin: SuperLinkPlugin) {
		super(leaf);
		const source = (): NoteSource | null => (this.file ? { kind: "vault", path: this.file.path } : null);
		this.viewer = new NoteViewer(this.contentEl, plugin, {
			getSource: source,
			followLink: (link) => {
				if (link.target.kind === "note" && link.target.sameNote) {
					const page = this.viewer.pageForId(link.target.pageId);
					if (!page) return void new Notice(t().linkPageMissing);
					this.pageHistory.push(this.viewer.currentPage);
					this.viewer.setCanGoBack(true);
					void this.viewer.go(page);
				} else {
					// other notes open in the SuperLink viewer
					const r = plugin.resolveLink(link);
					if (r.kind === "note") void plugin.openNote(r.source, true, r.pageId);
					else plugin.openResolved(r);
				}
			},
			back: () => {
				const p = this.pageHistory.pop();
				this.viewer.setCanGoBack(this.pageHistory.length > 0);
				if (p) void this.viewer.go(p);
			},
		});
		this.viewer.build();
		this.watcher = new NoteWatcher(
			this,
			plugin,
			() => this.file?.path ?? null,
			() => void this.reload(),
		);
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
		this.pageHistory = [];
		this.viewer.setCanGoBack(false);
		await this.viewer.load(new Uint8Array(await this.app.vault.readBinary(file)));
	}
	async reload(): Promise<void> {
		if (this.file)
			await this.viewer.load(new Uint8Array(await this.app.vault.readBinary(this.file)), this.viewer.currentPage, true);
	}
	refreshTheme(): void {
		this.viewer.applyTheme();
	}
	async onUnloadFile(): Promise<void> {
		this.viewer.destroy();
	}
	async onClose(): Promise<void> {
		this.watcher.stop();
		await super.onClose();
	}
}

// ---------- finding notes

export interface NoteItem {
	source: NoteSource;
	/** "supernote" = inside the Supernote folder; "vault" = elsewhere in the vault */
	group: "supernote" | "vault";
	/** path relative to its root, for display */
	label: string;
	mtime: number;
}

export function listLocalNotes(root: string): NoteItem[] {
	const out: NoteItem[] = [];
	if (!root || !Platform.isDesktopApp) return out;
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require("fs") as typeof import("fs");
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const nodePath = require("path") as typeof import("path");
	const walk = (dir: string, depth: number) => {
		if (depth > 8 || out.length > 5000) return;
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
			else if (/\.note$/i.test(e.name)) {
				let mtime = 0;
				try {
					mtime = fs.statSync(full).mtimeMs;
				} catch {
					/* ignore */
				}
				out.push({
					source: { kind: "fs", path: full },
					group: "supernote",
					label: nodePath.relative(root, full).normalize("NFC"),
					mtime,
				});
			}
		}
	};
	walk(root, 0);
	return out;
}

export function collectNotes(plugin: SuperLinkPlugin): NoteItem[] {
	const root = supernoteRoot(plugin.settings);
	const vaultRoot = root?.kind === "vault" ? root.path : null;
	// when reading the external folder, the vault folder only holds mirrored copies: don't list twice
	const mirrorFolder = root?.kind === "fs" && plugin.settings.mirrorToVault ? plugin.settings.supernoteVaultFolder : null;
	const vaultNotes: NoteItem[] = plugin.app.vault
		.getFiles()
		.filter((f) => f.extension.toLowerCase() === "note")
		.filter((f) => !mirrorFolder || !inVaultFolder(f.path, mirrorFolder))
		.map((f) => {
			const inRoot = vaultRoot !== null && inVaultFolder(f.path, vaultRoot);
			return {
				source: { kind: "vault" as const, path: f.path },
				group: inRoot ? ("supernote" as const) : ("vault" as const),
				label: inRoot ? f.path.slice(vaultRoot!.length + 1) : f.path,
				mtime: f.stat.mtime,
			};
		});
	const external = root?.kind === "fs" ? listLocalNotes(root.path) : [];
	return [...external, ...vaultNotes];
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
			text: match.item.group === "vault" ? t().vaultBadge : t().folderBadge,
			cls: "superlink-badge",
		});
	}
	onChooseItem(i: NoteItem): void {
		this.onPick(i);
	}
}
