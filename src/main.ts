import { MarkdownView, Notice, Platform, Plugin, TFile, WorkspaceLeaf, moment } from "obsidian";
import { DEFAULT_SETTINGS, SuperLinkSettings, SuperLinkSettingTab } from "./settings";
import { setLanguage, t } from "./i18n";
import type { FormatOptions } from "./format";
import { ImportModal, readLocalFile } from "./importModal";
import { SuperLinkNoteListView, VIEW_TYPE_SUPERLINK_LIST } from "./noteList";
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

		this.addRibbonIcon("book-down", t().ribbonImport, () => new ImportModal(this.app, this).open());
		this.addRibbonIcon("notebook-tabs", t().ribbonList, () => void this.openNoteList());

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
			callback: () => this.reimportLast(),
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

		this.addSettingTab(new SuperLinkSettingTab(this.app, this));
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
			formatDate: (ms) => moment(ms).format(s.dateFormat || "YYYY-MM-DD"),
			pageLabel: t().pageLabel,
			commentLabel: t().commentLabel,
			handwritingLabel: t().handwritingLabel,
		};
	}

	private reimportLast(): void {
		if (!Platform.isDesktopApp) {
			new Notice(t().desktopOnlyPath);
			return;
		}
		const path = this.settings.backupPath;
		if (!path) {
			new Notice(t().noLastFile);
			new ImportModal(this.app, this).open();
			return;
		}
		try {
			new ImportModal(this.app, this, readLocalFile(path)).open();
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
	async openNote(source: NoteSource, newPane = false): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_SUPERLINK)[0];
		const leaf = existing && !newPane ? existing : this.app.workspace.getLeaf("split", "vertical");
		await leaf.setViewState({ type: VIEW_TYPE_SUPERLINK, active: true, state: { source, page: 1 } });
		await this.app.workspace.revealLeaf(leaf);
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
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
