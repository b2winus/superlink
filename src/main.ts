import { Notice, Platform, Plugin, TFile, moment } from "obsidian";
import { DEFAULT_SETTINGS, SuperLinkSettings, SuperLinkSettingTab } from "./settings";
import { setLanguage, t } from "./i18n";
import type { FormatOptions } from "./format";
import { ImportModal, readLocalFile } from "./importModal";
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

	async onload(): Promise<void> {
		await this.loadSettings();
		setLanguage(this.settings.language);

		this.registerView(VIEW_TYPE_SUPERLINK, (leaf) => new SuperLinkNoteView(leaf));

		if (this.settings.registerNoteExtension) {
			try {
				this.registerView(VIEW_TYPE_SUPERLINK_FILE, (leaf) => new SuperLinkNoteFileView(leaf));
				this.registerExtensions(["note"], VIEW_TYPE_SUPERLINK_FILE);
			} catch (e) {
				console.warn("SuperLink: .note is already handled by another plugin", e);
			}
		}

		this.addRibbonIcon("book-down", t().ribbonImport, () => new ImportModal(this.app, this).open());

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

	/** Opens a note in a pane to the right of the current one (split view). */
	async openNote(source: NoteSource): Promise<void> {
		const leaf = this.app.workspace.getLeaf("split", "vertical");
		await leaf.setViewState({ type: VIEW_TYPE_SUPERLINK, active: true, state: { source, page: 1 } });
		this.app.workspace.revealLeaf(leaf);
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
