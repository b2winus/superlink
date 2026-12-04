import { App, MarkdownView, Menu, Notice, Plugin, TFile, WorkspaceLeaf } from "obsidian";
import { formatTime } from "./util";
import { applySyncChoice, migrateSyncChoice, DEFAULT_SETTINGS, SuperLinkSettings, SuperLinkSettingTab } from "./settings";
import { setLanguage, t } from "./i18n";
import type { FormatOptions } from "./format";
import { ImportModal } from "./importModal";
import { findBackups } from "./supernoteFolder";
import { loadNodeModules } from "./node";
import { mirrorAvailable, mirrorToVault } from "./mirror";
import { SuperLinkNoteListView, VIEW_TYPE_SUPERLINK_LIST } from "./noteList";
import { NoteLink, baseNameOf, matchByDevicePath } from "./links";

export type ResolvedLink =
	| { kind: "note"; source: NoteSource; pageId: string | null }
	| { kind: "url"; url: string }
	| { kind: "vaultFile"; path: string }
	| { kind: "missing"; name: string };
import {
	NotePickerModal,
	NoteSource,
	SuperLinkNoteFileView,
	SuperLinkNoteView,
	VIEW_TYPE_SUPERLINK,
	VIEW_TYPE_SUPERLINK_FILE,
	collectNotes,
} from "./noteView";

export default class SuperLinkPlugin extends Plugin {
	settings!: SuperLinkSettings;
	private lastMarkdownLeaf: WorkspaceLeaf | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();
		loadNodeModules();
		setLanguage(this.settings.language);

		this.registerView(VIEW_TYPE_SUPERLINK, (leaf) => new SuperLinkNoteView(leaf, this));
		this.registerView(VIEW_TYPE_SUPERLINK_LIST, (leaf) => new SuperLinkNoteListView(leaf, this));

		// remember the last markdown editor, so the viewer can insert into it
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", (leaf) => {
				if (leaf?.view instanceof MarkdownView) this.lastMarkdownLeaf = leaf;
			}),
		);
		this.app.workspace.onLayoutReady(() => {
			const v = this.app.workspace.getActiveViewOfType(MarkdownView);
			if (v) this.lastMarkdownLeaf = v.leaf;
		});

		if (this.settings.registerNoteExtension) {
			try {
				this.registerView(VIEW_TYPE_SUPERLINK_FILE, (leaf) => new SuperLinkNoteFileView(leaf, this));
				this.registerExtensions(["note"], VIEW_TYPE_SUPERLINK_FILE);
			} catch (e) {
				console.warn("SuperLink: .note is already handled by another plugin", e);
			}
		}

		// One ribbon icon: click = the chosen action, right-click = menu with every action
		this.ribbonEl = this.addRibbonIcon("notebook-tabs", "SuperLink", (evt) => this.onRibbonClick(evt));
		this.registerDomEvent(this.ribbonEl, "contextmenu", (evt) => {
			evt.preventDefault();
			this.ribbonMenu().showAtMouseEvent(evt);
		});
		this.updateRibbon();

		this.addCommand({
			id: "open-note-list",
			name: t().cmdOpenList,
			callback: () => void this.openNoteList(),
		});

		this.addCommand({
			id: "import-snbak",
			name: t().cmdImport,
			callback: () => new ImportModal(this.app, this).open(),
		});

		this.addCommand({
			id: "reimport-last-snbak",
			name: t().cmdImportLast,
			callback: () => void this.reimportLast(),
		});

		this.addCommand({
			id: "open-supernote-note",
			name: t().cmdOpenNote,
			callback: () => this.pickNote(),
		});

		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (file instanceof TFile && file.extension.toLowerCase() === "note") {
					menu.addItem((i) =>
						i
							.setTitle(t().menuOpenInViewer)
							.setIcon("notebook-pen")
							.onClick(() => this.openNote({ kind: "vault", path: file.path })),
					);
				}
			}),
		);

		this.addCommand({
			id: "mirror-supernote-folder",
			name: t().cmdMirror,
			checkCallback: (checking) => {
				if (!mirrorAvailable(this.settings)) return false;
				if (!checking) void this.runMirror(true);
				return true;
			},
		});
		this.app.workspace.onLayoutReady(() => void this.runMirror(false));
		this.registerInterval(window.setInterval(() => void this.runMirror(false), 5 * 60 * 1000));

		this.addSettingTab(new SuperLinkSettingTab(this.app, this));
	}

	private ribbonEl: HTMLElement | null = null;

	private onRibbonClick(evt: MouseEvent): void {
		const action = this.settings.ribbonClick;
		if (action === "import") new ImportModal(this.app, this).open();
		else if (action === "menu") this.ribbonMenu().showAtMouseEvent(evt);
		else void this.openNoteList();
	}

	/** Tooltip follows the click setting (language too). */
	updateRibbon(): void {
		if (!this.ribbonEl) return;
		const left = { list: t().ribbonClickList, import: t().ribbonClickImport, menu: t().ribbonClickMenu }[this.settings.ribbonClick];
		this.ribbonEl.setAttr("aria-label", t().ribbonTooltip(left));
	}

	private ribbonMenu(): Menu {
		const menu = new Menu();
		const item = (title: string, icon: string, run: () => void) => menu.addItem((i) => i.setTitle(title).setIcon(icon).onClick(run));
		item(t().cmdOpenList, "notebook-tabs", () => void this.openNoteList());
		item(t().cmdOpenNote, "file-search", () => this.pickNote());
		menu.addSeparator();
		item(t().cmdImport, "book-down", () => new ImportModal(this.app, this).open());
		item(t().cmdImportLast, "history", () => void this.reimportLast());
		if (mirrorAvailable(this.settings)) item(t().cmdMirror, "folder-sync", () => void this.runMirror(true));
		menu.addSeparator();
		item(t().menuSettings, "settings", () => {
			const setting = (this.app as App & { setting?: { open(): void; openTabById(id: string): void } }).setting;
			setting?.open();
			setting?.openTabById(this.manifest.id);
		});
		return menu;
	}

	formatOptions(): FormatOptions {
		const s = this.settings;
		return {
			format: s.format,
			calloutType: s.calloutType,
			calloutFolded: s.calloutFolded,
			customTemplate: s.customTemplate,
			showPage: s.showPage,
			showDate: s.showDate,
			showCategory: s.showCategory,
			formatDate: (ms) => formatTime(ms, s.dateFormat || "YYYY-MM-DD"),
			pageLabel: t().pageLabel,
			commentLabel: t().commentLabel,
			handwritingLabel: t().handwritingLabel,
			hubHeadingDefault: t().hubHeadingDefault,
			sourceTag: this.settings.sourceTag,
		};
	}

	private mirroring = false;

	/** Copies new/changed Supernote files from the external folder into the vault (desktop). */
	async runMirror(manual: boolean): Promise<void> {
		if (this.mirroring) return;
		if (!mirrorAvailable(this.settings) || (!manual && !this.settings.mirrorToVault)) {
			if (manual) new Notice(t().mirrorUnavailable);
			return;
		}
		this.mirroring = true;
		try {
			const r = await mirrorToVault(this.app, this.settings, this.settings.mirrorManifest);
			if (r.copied || r.updated) await this.saveSettings();
			if (manual || r.copied || r.updated) new Notice(t().mirrorDone(r.copied, r.updated, r.errors));
			if (r.copied || r.updated) this.refreshNoteLists();
		} finally {
			this.mirroring = false;
		}
	}

	/** Imports the newest backup found in the Supernote folder (or the last chosen file). */
	private async reimportLast(): Promise<void> {
		const latest = findBackups(this.app, this.settings)[0];
		if (!latest) {
			new Notice(t().noLastFile);
			new ImportModal(this.app, this).open();
			return;
		}
		try {
			new ImportModal(this.app, this, await latest.read()).open();
		} catch (e) {
			new Notice(`${t().errorRead}: ${(e as Error).message}`);
		}
	}

	private pickNote(): void {
		const items = collectNotes(this);
		if (!items.length) {
			new Notice(t().noNotesFound, 8000);
			return;
		}
		new NotePickerModal(this.app, items, (i) => void this.openNote(i.source)).open();
	}

	/**
	 * Opens a note in the viewer. Reuses an open SuperLink viewer; otherwise opens one in a
	 * split to the right. `newPane` forces a new split.
	 */
	async openNote(source: NoteSource, newPane = false, pageId: string | null = null): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_SUPERLINK)[0];
		const leaf = existing && !newPane ? existing : this.app.workspace.getLeaf("split", "vertical");
		await leaf.setViewState({ type: VIEW_TYPE_SUPERLINK, active: true, state: { source, page: 1, pageId } });
		await this.app.workspace.revealLeaf(leaf);
	}

	/** Works out where a link in a Supernote note points on this computer. */
	resolveLink(link: NoteLink): ResolvedLink {
		const target = link.target;
		if (target.kind === "url") return { kind: "url", url: target.url };
		if (target.kind === "note") {
			const candidates = collectNotes(this).map((i) => ({ path: i.source.path, source: i.source }));
			const hit = matchByDevicePath(target.devicePath, candidates);
			if (hit) return { kind: "note", source: hit.source, pageId: target.pageId };
			return { kind: "missing", name: baseNameOf(target.devicePath) };
		}
		// a document (PDF, EPUB…): look for it in the vault
		const files = this.app.vault.getFiles().map((f) => ({ path: f.path }));
		const hit = matchByDevicePath(target.devicePath, files);
		return hit ? { kind: "vaultFile", path: hit.path } : { kind: "missing", name: baseNameOf(target.devicePath) };
	}

	openResolved(r: ResolvedLink): void {
		if (r.kind === "url") window.open(r.url);
		else if (r.kind === "vaultFile") void this.app.workspace.openLinkText(r.path, "", "tab");
		else if (r.kind === "note") void this.openNote(r.source, false, r.pageId);
		else new Notice(t().linkMissing(r.name), 8000);
	}

	/** Shows the Supernote note list in the left sidebar. */
	async openNoteList(): Promise<void> {
		let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_SUPERLINK_LIST)[0];
		if (!leaf) {
			leaf = this.app.workspace.getLeftLeaf(false)!;
			await leaf.setViewState({ type: VIEW_TYPE_SUPERLINK_LIST, active: true });
		}
		await this.app.workspace.revealLeaf(leaf);
	}

	/** The markdown editor the user worked in most recently (target for "insert into note"). */
	lastMarkdownView(): MarkdownView | null {
		const leaf = this.lastMarkdownLeaf;
		if (leaf && leaf.view instanceof MarkdownView && leaf.view.file) {
			// still open?
			let open = false;
			this.app.workspace.iterateAllLeaves((l) => {
				if (l === leaf) open = true;
			});
			if (open) return leaf.view;
		}
		return this.app.workspace.getActiveViewOfType(MarkdownView);
	}

	/** Applies viewer appearance settings to open viewers. */
	refreshViewers(): void {
		for (const type of [VIEW_TYPE_SUPERLINK, VIEW_TYPE_SUPERLINK_FILE]) {
			for (const leaf of this.app.workspace.getLeavesOfType(type)) {
				(leaf.view as unknown as { refreshTheme?: () => void }).refreshTheme?.();
			}
		}
	}

	refreshNoteLists(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_SUPERLINK_LIST)) {
			(leaf.view as SuperLinkNoteListView).refresh();
		}
	}

	async loadSettings(): Promise<void> {
		const data = ((await this.loadData()) ?? {}) as Partial<SuperLinkSettings>;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
		// before 0.5.0 there was only an external folder; keep using it
		if (data.supernoteLocation === undefined && data.noteFolder) this.settings.supernoteLocation = "external";
		migrateSyncChoice(this.settings, data);
		applySyncChoice(this.settings);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
