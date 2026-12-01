import { App, Notice, Platform, PluginSettingTab, Setting, requireApiVersion } from "obsidian";
import { formatTime } from "./util";
import type { SettingDefinitionItem } from "obsidian";
import { FolderSuggest, PathSuggest } from "./suggest";
import { OcrEngine, appleOcrAvailable, recognize } from "./ocr";
import { vaultFolderExists } from "./supernoteFolder";
import type SuperLinkPlugin from "./main";
import { DEFAULT_CUSTOM_TEMPLATE, HighlightFormat, renderHighlight } from "./format";
import { Lang, setLanguage, t } from "./i18n";
import type { Highlight } from "./snbak";

export interface SuperLinkSettings {
	language: Lang;
	highlightsFolder: string;
	attachmentsFolder: string;
	backupPath: string;
	cleanTitles: boolean;
	mergeDuplicates: boolean;
	/** "bookNote": write into the book's Bookdrop note when one is found; "superlink": always stand-alone notes */
	writeTo: "bookNote" | "superlink";
	/** Shared section heading in book notes; empty = "Highlights" */
	hubHeading: string;
	/** SuperLink's sub-section inside it; empty = "Supernote" */
	hubSubheading: string;
	/** Tag added to every highlight, without "#"; empty = no tag */
	sourceTag: string;
	format: HighlightFormat;
	calloutType: string;
	calloutFolded: boolean;
	customTemplate: string;
	showPage: boolean;
	showDate: boolean;
	showCategory: boolean;
	dateFormat: string;
	/** Where synced Supernote data lives: a vault folder (all devices) or an external folder (desktop) */
	supernoteLocation: "vault" | "external";
	supernoteVaultFolder: string;
	/** external absolute path (desktop only) */
	noteFolder: string;
	/** desktop: copy .note/.snbak from the external folder into the vault folder for other devices */
	mirrorToVault: boolean;
	mirrorManifest: Record<string, number>;
	registerNoteExtension: boolean;
	viewerShowSidebar: boolean;
	/** What a left click on the ribbon icon does (right-click always shows the menu) */
	ribbonClick: "list" | "import" | "menu";
	viewerInvert: "auto" | "on" | "off";
	viewerAutoRefresh: boolean;
	insertSourceCaption: boolean;
	handwritingMode: "image" | "text" | "both";
	ocrEngine: OcrEngine;
	ocrLanguages: string;
	claudeApiKey: string;
	claudeModel: string;
}

export const DEFAULT_SETTINGS: SuperLinkSettings = {
	language: "auto",
	highlightsFolder: "Supernote/Highlights",
	attachmentsFolder: "Supernote/Highlights/attachments",
	backupPath: "",
	cleanTitles: true,
	mergeDuplicates: true,
	writeTo: "bookNote",
	hubHeading: "",
	hubSubheading: "",
	sourceTag: "supernote",
	format: "callout",
	calloutType: "quote",
	calloutFolded: false,
	customTemplate: DEFAULT_CUSTOM_TEMPLATE,
	showPage: true,
	showDate: true,
	showCategory: true,
	dateFormat: "YYYY-MM-DD",
	supernoteLocation: "vault",
	supernoteVaultFolder: "Supernote",
	noteFolder: "",
	mirrorToVault: false,
	mirrorManifest: {},
	registerNoteExtension: false,
	viewerShowSidebar: true,
	ribbonClick: "list",
	viewerInvert: "auto",
	viewerAutoRefresh: true,
	insertSourceCaption: true,
	handwritingMode: "image",
	ocrEngine: "apple",
	ocrLanguages: "ko-KR,en-US",
	claudeApiKey: "",
	claudeModel: "claude-haiku-5-5",
};

/** Draws sample text to a PNG so the OCR engine can be tested without a backup. */
async function samplePng(): Promise<Uint8Array> {
	const canvas = createEl("canvas", { attr: { width: 900, height: 140 } });
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas is not available");
	ctx.fillStyle = "#fff";
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.fillStyle = "#000";
	ctx.font = "56px 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif";
	ctx.fillText("손글씨 인식 테스트 SuperLink", 30, 90);
	const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
	if (!blob) throw new Error("Could not draw the sample image");
	return new Uint8Array(await blob.arrayBuffer());
}

const SAMPLE: Highlight = {
	id: "sample",
	ids: ["sample"],
	text: "그래서 로렌스 형제는 종종 하나님께 자기가 지금 뭔가에 속고 있는 게 아닌지 조심스럽게 여쭈었다.",
	comment: "",
	handwriteName: null,
	page: 17,
	chapter: 0,
	position: 0,
	created: Date.UTC(2026, 10, 30),
	modified: Date.UTC(2026, 10, 30),
	categories: ["Sermon"],
	sourcePath: "",
};

/** One settings row: its label, when it shows, and how its control is drawn. */
interface Row {
	name: string;
	desc?: string;
	visible?: () => boolean;
	render: (setting: Setting) => void;
}

interface Group {
	heading?: string;
	visible?: () => boolean;
	rows: Row[];
}

export class SuperLinkSettingTab extends PluginSettingTab {
	private previewEl: HTMLElement | null = null;

	constructor(
		app: App,
		private plugin: SuperLinkPlugin,
	) {
		super(app, plugin);
	}

	private get s(): SuperLinkSettings {
		return this.plugin.settings;
	}

	private async save(): Promise<void> {
		await this.plugin.saveSettings();
	}

	/** Redraws the tab after a change that shows or hides other rows. */
	private redraw(): void {
		if (requireApiVersion("1.13.0")) this.update();
		else this.display();
	}

	private refreshPreview(): void {
		if (!this.previewEl) return;
		this.previewEl.setText(
			renderHighlight(SAMPLE, "", {
				...this.plugin.formatOptions(),
				formatDate: (ms) => formatTime(ms, this.s.dateFormat),
			}),
		);
	}

	// ---------- reusable controls

	private text(
		setting: Setting,
		get: () => string,
		set: (v: string) => void,
		opts: { placeholder?: string; wide?: boolean; password?: boolean; preview?: boolean } = {},
	): HTMLInputElement {
		let input!: HTMLInputElement;
		setting.addText((tx) => {
			input = tx.inputEl;
			if (opts.wide) tx.inputEl.addClass("superlink-wide-input");
			if (opts.password) tx.inputEl.type = "password";
			tx.setPlaceholder(opts.placeholder ?? "")
				.setValue(get())
				.onChange((v) => {
					set(v);
					void this.save().then(() => {
						if (opts.preview) this.refreshPreview();
					});
				});
		});
		return input;
	}

	private toggle(setting: Setting, get: () => boolean, set: (v: boolean) => void, after?: () => void): void {
		setting.addToggle((tg) =>
			tg.setValue(get()).onChange((v) => {
				set(v);
				void this.save().then(() => after?.());
			}),
		);
	}

	private dropdown(
		setting: Setting,
		options: Record<string, string>,
		get: () => string,
		set: (v: string) => void,
		after?: () => void,
	): void {
		setting.addDropdown((d) =>
			d
				.addOptions(options)
				.setValue(get())
				.onChange((v) => {
					set(v);
					void this.save().then(() => after?.());
				}),
		);
	}

	private folder(setting: Setting, get: () => string, set: (v: string) => void, placeholder: string): void {
		const input = this.text(setting, get, set, { placeholder });
		new FolderSuggest(this.app, input, (v) => {
			set(v);
			void this.save();
		});
	}

	private path(setting: Setting, get: () => string, set: (v: string) => void, placeholder: string, ext: string[] = []): void {
		const input = this.text(setting, get, set, { placeholder, wide: true });
		new PathSuggest(
			this.app,
			input,
			(v) => {
				set(v);
				void this.save();
			},
			ext,
		);
	}

	// ---------- layout (shared by both rendering paths)

	private layout(): Group[] {
		const s = this.s;
		const refreshLists = () => this.plugin.refreshNoteLists();
		const folderMissing =
			s.supernoteVaultFolder && !vaultFolderExists(this.app, s.supernoteVaultFolder) ? ` ${t().folderMissing}` : "";
		const appleNote = s.ocrEngine === "apple" && !appleOcrAvailable() ? ` ${t().ocrAppleUnavailable}` : "";

		return [
			{
				rows: [
					{
						name: t().sLanguage,
						desc: t().sLanguageDesc,
						render: (st) =>
							this.dropdown(
								st,
								{ auto: "Auto", ko: "한국어", en: "English", zh: "中文（简体）" },
								() => s.language,
								(v) => {
									s.language = v as Lang;
									setLanguage(s.language);
								},
								() => {
									this.plugin.updateRibbon();
									this.redraw();
								},
							),
					},
					{
						name: t().sRibbonClick,
						desc: t().sRibbonClickDesc,
						render: (st) =>
							this.dropdown(
								st,
								{ list: t().ribbonClickList, import: t().ribbonClickImport, menu: t().ribbonClickMenu },
								() => s.ribbonClick,
								(v) => (s.ribbonClick = v as SuperLinkSettings["ribbonClick"]),
								() => this.plugin.updateRibbon(),
							),
					},
				],
			},
			{
				heading: t().sSupernoteFolder,
				rows: [
					{
						name: t().sLocation,
						desc: `${t().sSupernoteFolderIntro} ${t().sLocationDesc}`,
						render: (st) =>
							this.dropdown(
								st,
								{ vault: t().locVault, external: t().locExternal },
								() => s.supernoteLocation,
								(v) => (s.supernoteLocation = v as SuperLinkSettings["supernoteLocation"]),
								() => {
									refreshLists();
									this.redraw();
								},
							),
					},
					{
						name: t().sVaultFolder,
						desc: (s.supernoteLocation === "vault" ? t().sVaultFolderDesc : t().sVaultFolderFallbackDesc) + folderMissing,
						render: (st) => {
							this.folder(
								st,
								() => s.supernoteVaultFolder,
								(v) => {
									s.supernoteVaultFolder = v.trim().replace(/\/+$/, "");
									refreshLists();
								},
								"Supernote",
							);
						},
					},
					{
						name: t().sNoteFolder,
						desc: Platform.isDesktopApp ? t().sNoteFolderDesc : t().externalOnMobile,
						visible: () => s.supernoteLocation === "external",
						render: (st) => {
							if (!Platform.isDesktopApp) {
								st.descEl.addClass("superlink-warning");
								return;
							}
							this.path(
								st,
								() => s.noteFolder,
								(v) => {
									s.noteFolder = v.trim().replace(/[\\/]+$/, "");
									refreshLists();
								},
								"/Users/me/Dropbox/Supernote",
							);
						},
					},
					{
						name: t().sMirror,
						desc: t().sMirrorDesc,
						visible: () => s.supernoteLocation === "external" && Platform.isDesktopApp,
						render: (st) => {
							this.toggle(
								st,
								() => s.mirrorToVault,
								(v) => (s.mirrorToVault = v),
								() => {
									if (s.mirrorToVault) void this.plugin.runMirror(true);
								},
							);
							st.addButton((b) => b.setButtonText(t().mirrorNow).onClick(() => void this.plugin.runMirror(true)));
						},
					},
				],
			},
			{
				heading: t().sImport,
				rows: [
					{
						name: t().sWriteTo,
						desc: t().sWriteToDesc,
						render: (st) =>
							this.dropdown(
								st,
								{ bookNote: t().writeToBookNote, superlink: t().writeToSuperlink },
								() => s.writeTo,
								(v) => (s.writeTo = v as SuperLinkSettings["writeTo"]),
								() => this.redraw(),
							),
					},
					{
						name: t().sHubHeading,
						desc: t().sHubHeadingDesc,
						visible: () => s.writeTo === "bookNote",
						render: (st) =>
							this.text(
								st,
								() => s.hubHeading,
								(v) => (s.hubHeading = v.replace(/^#+\s*/, "").trim()),
								{ placeholder: t().hubHeadingDefault },
							),
					},
					{
						name: t().sHubSubheading,
						desc: t().sHubSubheadingDesc,
						visible: () => s.writeTo === "bookNote",
						render: (st) =>
							this.text(
								st,
								() => s.hubSubheading,
								(v) => (s.hubSubheading = v.replace(/^#+\s*/, "").trim()),
								{ placeholder: "Supernote" },
							),
					},
					{
						name: t().sSourceTag,
						desc: t().sSourceTagDesc,
						render: (st) =>
							this.text(st, () => s.sourceTag, (v) => (s.sourceTag = v.replace(/^#+/, "").trim()), {
								placeholder: "supernote",
								preview: true,
							}),
					},
					{
						name: t().sFolder,
						desc: s.writeTo === "bookNote" ? t().sFolderDescHub : t().sFolderDesc,
						render: (st) =>
							this.folder(
								st,
								() => s.highlightsFolder,
								(v) => (s.highlightsFolder = v.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.highlightsFolder),
								DEFAULT_SETTINGS.highlightsFolder,
							),
					},
					{
						name: t().sAttach,
						desc: t().sAttachDesc,
						render: (st) =>
							this.folder(
								st,
								() => s.attachmentsFolder,
								(v) => (s.attachmentsFolder = v.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.attachmentsFolder),
								DEFAULT_SETTINGS.attachmentsFolder,
							),
					},
					{
						name: t().sBackupPath,
						desc: t().sBackupPathDesc,
						visible: () => Platform.isDesktopApp,
						render: (st) =>
							this.path(
								st,
								() => s.backupPath,
								(v) => (s.backupPath = v.trim()),
								"/Users/me/Dropbox/Supernote/EXPORT/Supernote_….snbak",
								[".snbak"],
							),
					},
					{
						name: t().sCleanTitles,
						desc: t().sCleanTitlesDesc,
						render: (st) => this.toggle(st, () => s.cleanTitles, (v) => (s.cleanTitles = v)),
					},
					{
						name: t().sMerge,
						desc: t().sMergeDesc,
						render: (st) => this.toggle(st, () => s.mergeDuplicates, (v) => (s.mergeDuplicates = v)),
					},
				],
			},
			{
				heading: t().sFormat,
				rows: [
					{
						name: t().sFormat,
						desc: t().sFormatDesc,
						render: (st) =>
							this.dropdown(
								st,
								{ callout: t().fCallout, blockquote: t().fBlockquote, plain: t().fPlain, custom: t().fCustom },
								() => s.format,
								(v) => (s.format = v as HighlightFormat),
								() => this.redraw(),
							),
					},
					{
						name: t().sCalloutType,
						desc: t().sCalloutTypeDesc,
						visible: () => s.format === "callout",
						render: (st) =>
							this.text(st, () => s.calloutType, (v) => (s.calloutType = v.trim() || "quote"), { preview: true }),
					},
					{
						name: t().sCalloutFolded,
						visible: () => s.format === "callout",
						render: (st) => this.toggle(st, () => s.calloutFolded, (v) => (s.calloutFolded = v), () => this.refreshPreview()),
					},
					{
						name: t().sTemplate,
						desc: t().sTemplateDesc,
						visible: () => s.format === "custom",
						render: (st) => {
							st.addTextArea((ta) => {
								ta.inputEl.rows = 8;
								ta.inputEl.addClass("superlink-template");
								ta.setValue(s.customTemplate).onChange((v) => {
									s.customTemplate = v;
									void this.save().then(() => this.refreshPreview());
								});
							});
							st.addExtraButton((b) =>
								b.setIcon("rotate-ccw").onClick(() => {
									s.customTemplate = DEFAULT_CUSTOM_TEMPLATE;
									void this.save().then(() => this.redraw());
								}),
							);
						},
					},
					{
						name: t().sShowPage,
						visible: () => s.format !== "custom",
						render: (st) => this.toggle(st, () => s.showPage, (v) => (s.showPage = v), () => this.refreshPreview()),
					},
					{
						name: t().sShowDate,
						visible: () => s.format !== "custom",
						render: (st) => this.toggle(st, () => s.showDate, (v) => (s.showDate = v), () => this.refreshPreview()),
					},
					{
						name: t().sShowCategory,
						desc: t().sShowCategoryDesc,
						visible: () => s.format !== "custom",
						render: (st) =>
							this.toggle(st, () => s.showCategory, (v) => (s.showCategory = v), () => this.refreshPreview()),
					},
					{
						name: t().sDateFormat,
						desc: t().sDateFormatDesc,
						render: (st) =>
							this.text(st, () => s.dateFormat, (v) => (s.dateFormat = v.trim() || "YYYY-MM-DD"), { preview: true }),
					},
					{
						name: t().sPreview,
						render: (st) => {
							st.settingEl.addClass("superlink-preview-setting");
							this.previewEl = st.settingEl.createEl("pre", { cls: "superlink-preview" });
							this.refreshPreview();
						},
					},
				],
			},
			{
				heading: t().sHandwriting,
				rows: [
					{
						name: t().sHwMode,
						desc: t().sHwModeDesc,
						render: (st) =>
							this.dropdown(
								st,
								{ image: t().hwImage, text: t().hwText, both: t().hwBoth },
								() => s.handwritingMode,
								(v) => (s.handwritingMode = v as SuperLinkSettings["handwritingMode"]),
								() => this.redraw(),
							),
					},
					{
						name: t().sOcrEngine,
						desc: t().sOcrEngineDesc + appleNote,
						visible: () => s.handwritingMode !== "image",
						render: (st) =>
							this.dropdown(
								st,
								{ apple: t().ocrApple, claude: t().ocrClaude },
								() => s.ocrEngine,
								(v) => (s.ocrEngine = v as OcrEngine),
								() => this.redraw(),
							),
					},
					{
						name: t().sOcrLangs,
						desc: t().sOcrLangsDesc,
						visible: () => s.handwritingMode !== "image" && s.ocrEngine === "apple",
						render: (st) =>
							this.text(st, () => s.ocrLanguages, (v) => (s.ocrLanguages = v.replace(/\s+/g, "") || "ko-KR,en-US")),
					},
					{
						name: t().sClaudeKey,
						desc: t().sClaudeKeyDesc,
						visible: () => s.handwritingMode !== "image" && s.ocrEngine === "claude",
						render: (st) =>
							this.text(st, () => s.claudeApiKey, (v) => (s.claudeApiKey = v.trim()), {
								placeholder: "sk-ant-…",
								password: true,
							}),
					},
					{
						name: t().sClaudeModel,
						visible: () => s.handwritingMode !== "image" && s.ocrEngine === "claude",
						render: (st) =>
							this.text(st, () => s.claudeModel, (v) => (s.claudeModel = v.trim() || DEFAULT_SETTINGS.claudeModel)),
					},
					{
						name: t().sOcrTest,
						desc: t().sOcrTestDesc,
						visible: () => s.handwritingMode !== "image",
						render: (st) =>
							st.addButton((b) =>
								b.setButtonText(t().sOcrTestButton).onClick(() => {
									b.setDisabled(true);
									void samplePng()
										.then((png) =>
											recognize(png, {
												engine: s.ocrEngine,
												languages: s.ocrLanguages,
												claudeApiKey: s.claudeApiKey,
												claudeModel: s.claudeModel,
											}),
										)
										.then((text) => new Notice(t().ocrTestResult(text), 8000))
										.catch((e: unknown) => new Notice(`SuperLink: ${e instanceof Error ? e.message : String(e)}`, 10000))
										.finally(() => b.setDisabled(false));
								}),
							),
					},
				],
			},
			{
				heading: t().sViewer,
				rows: [
					{
						name: t().sViewerSide,
						render: (st) => this.toggle(st, () => s.viewerShowSidebar, (v) => (s.viewerShowSidebar = v)),
					},
					{
						name: t().sInvert,
						desc: t().sInvertDesc,
						render: (st) =>
							this.dropdown(
								st,
								{ auto: t().invertAuto, on: t().invertOn, off: t().invertOff },
								() => s.viewerInvert,
								(v) => (s.viewerInvert = v as SuperLinkSettings["viewerInvert"]),
								() => this.plugin.refreshViewers(),
							),
					},
					{
						name: t().sAutoRefresh,
						desc: t().sAutoRefreshDesc,
						render: (st) => this.toggle(st, () => s.viewerAutoRefresh, (v) => (s.viewerAutoRefresh = v)),
					},
					{
						name: t().sInsertCaption,
						desc: t().sInsertCaptionDesc,
						render: (st) => this.toggle(st, () => s.insertSourceCaption, (v) => (s.insertSourceCaption = v)),
					},
					{
						name: t().sRegisterExt,
						desc: t().sRegisterExtDesc,
						render: (st) => this.toggle(st, () => s.registerNoteExtension, (v) => (s.registerNoteExtension = v)),
					},
				],
			},
		];
	}

	/** Obsidian 1.13+: declarative settings (also indexed by settings search). */
	getSettingDefinitions(): SettingDefinitionItem[] {
		return this.layout().map(
			(g): SettingDefinitionItem => ({
				type: "group",
				heading: g.heading,
				visible: g.visible,
				items: g.rows.map((r) => ({
					name: r.name,
					desc: r.desc,
					visible: r.visible,
					render: (setting: Setting) => r.render(setting),
				})),
			}),
		);
	}

	/** Obsidian before 1.13: draw the same layout by hand. */
	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		this.previewEl = null;
		for (const g of this.layout()) {
			if (g.visible && !g.visible()) continue;
			if (g.heading) new Setting(containerEl).setName(g.heading).setHeading();
			for (const r of g.rows) {
				if (r.visible && !r.visible()) continue;
				const setting = new Setting(containerEl).setName(r.name);
				if (r.desc) setting.setDesc(r.desc);
				r.render(setting);
			}
		}
	}
}
