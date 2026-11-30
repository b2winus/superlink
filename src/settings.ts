import { App, Platform, PluginSettingTab, Setting, moment } from "obsidian";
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
	format: HighlightFormat;
	calloutType: string;
	calloutFolded: boolean;
	customTemplate: string;
	showPage: boolean;
	showDate: boolean;
	showCategory: boolean;
	dateFormat: string;
	noteFolder: string;
	registerNoteExtension: boolean;
}

export const DEFAULT_SETTINGS: SuperLinkSettings = {
	language: "auto",
	highlightsFolder: "Supernote/Highlights",
	attachmentsFolder: "Supernote/Highlights/attachments",
	backupPath: "",
	cleanTitles: true,
	mergeDuplicates: true,
	format: "callout",
	calloutType: "quote",
	calloutFolded: false,
	customTemplate: DEFAULT_CUSTOM_TEMPLATE,
	showPage: true,
	showDate: true,
	showCategory: true,
	dateFormat: "YYYY-MM-DD",
	noteFolder: "",
	registerNoteExtension: false,
};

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

export class SuperLinkSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: SuperLinkPlugin) {
		super(app, plugin);
	}

	display(): void {
		const s = this.plugin.settings;
		const { containerEl } = this;
		containerEl.empty();
		const save = () => this.plugin.saveSettings();

		new Setting(containerEl)
			.setName(t().sLanguage)
			.setDesc(t().sLanguageDesc)
			.addDropdown((d) =>
				d
					.addOptions({ auto: "Auto", ko: "한국어", en: "English" })
					.setValue(s.language)
					.onChange(async (v) => {
						s.language = v as Lang;
						setLanguage(s.language);
						await save();
						this.display();
					}),
			);

		new Setting(containerEl).setName(t().sImport).setHeading();

		new Setting(containerEl)
			.setName(t().sFolder)
			.setDesc(t().sFolderDesc)
			.addText((tx) =>
				tx.setPlaceholder(DEFAULT_SETTINGS.highlightsFolder).setValue(s.highlightsFolder).onChange(async (v) => {
					s.highlightsFolder = v.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.highlightsFolder;
					await save();
				}),
			);

		new Setting(containerEl)
			.setName(t().sAttach)
			.setDesc(t().sAttachDesc)
			.addText((tx) =>
				tx.setPlaceholder(DEFAULT_SETTINGS.attachmentsFolder).setValue(s.attachmentsFolder).onChange(async (v) => {
					s.attachmentsFolder = v.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.attachmentsFolder;
					await save();
				}),
			);

		if (Platform.isDesktopApp) {
			new Setting(containerEl)
				.setName(t().sBackupPath)
				.setDesc(t().sBackupPathDesc)
				.addText((tx) => {
					tx.inputEl.style.width = "100%";
					tx.setPlaceholder("/Users/me/Dropbox/Supernote/EXPORT/Supernote_….snbak")
						.setValue(s.backupPath)
						.onChange(async (v) => {
							s.backupPath = v.trim();
							await save();
						});
				});
		}

		new Setting(containerEl)
			.setName(t().sCleanTitles)
			.setDesc(t().sCleanTitlesDesc)
			.addToggle((tg) => tg.setValue(s.cleanTitles).onChange(async (v) => ((s.cleanTitles = v), await save())));

		new Setting(containerEl)
			.setName(t().sMerge)
			.setDesc(t().sMergeDesc)
			.addToggle((tg) => tg.setValue(s.mergeDuplicates).onChange(async (v) => ((s.mergeDuplicates = v), await save())));

		// ---- format
		new Setting(containerEl)
			.setName(t().sFormat)
			.setDesc(t().sFormatDesc)
			.addDropdown((d) =>
				d
					.addOptions({
						callout: t().fCallout,
						blockquote: t().fBlockquote,
						plain: t().fPlain,
						custom: t().fCustom,
					})
					.setValue(s.format)
					.onChange(async (v) => {
						s.format = v as HighlightFormat;
						await save();
						this.display();
					}),
			);

		if (s.format === "callout") {
			new Setting(containerEl)
				.setName(t().sCalloutType)
				.setDesc(t().sCalloutTypeDesc)
				.addText((tx) =>
					tx.setValue(s.calloutType).onChange(async (v) => {
						s.calloutType = v.trim() || "quote";
						await save();
						renderPreview();
					}),
				);
			new Setting(containerEl).setName(t().sCalloutFolded).addToggle((tg) =>
				tg.setValue(s.calloutFolded).onChange(async (v) => {
					s.calloutFolded = v;
					await save();
					renderPreview();
				}),
			);
		}

		if (s.format === "custom") {
			const setting = new Setting(containerEl).setName(t().sTemplate).setDesc(t().sTemplateDesc);
			setting.addTextArea((ta) => {
				ta.inputEl.rows = 8;
				ta.inputEl.addClass("superlink-template");
				ta.setValue(s.customTemplate).onChange(async (v) => {
					s.customTemplate = v;
					await save();
					renderPreview();
				});
			});
			setting.addExtraButton((b) =>
				b.setIcon("rotate-ccw").onClick(async () => {
					s.customTemplate = DEFAULT_CUSTOM_TEMPLATE;
					await save();
					this.display();
				}),
			);
		}

		const toggle = (name: string, key: "showPage" | "showDate" | "showCategory", desc?: string) => {
			const st = new Setting(containerEl).setName(name);
			if (desc) st.setDesc(desc);
			st.addToggle((tg) =>
				tg.setValue(s[key]).onChange(async (v) => {
					s[key] = v;
					await save();
					renderPreview();
				}),
			);
		};
		if (s.format !== "custom") {
			toggle(t().sShowPage, "showPage");
			toggle(t().sShowDate, "showDate");
			toggle(t().sShowCategory, "showCategory", t().sShowCategoryDesc);
		}

		new Setting(containerEl)
			.setName(t().sDateFormat)
			.setDesc(t().sDateFormatDesc)
			.addText((tx) =>
				tx.setValue(s.dateFormat).onChange(async (v) => {
					s.dateFormat = v.trim() || "YYYY-MM-DD";
					await save();
					renderPreview();
				}),
			);

		new Setting(containerEl).setName(t().sPreview);
		const preview = containerEl.createEl("pre", { cls: "superlink-preview" });
		const renderPreview = () => {
			preview.setText(
				renderHighlight(SAMPLE, "", {
					...this.plugin.formatOptions(),
					formatDate: (ms) => moment(ms).format(s.dateFormat),
				}),
			);
		};
		renderPreview();

		// ---- viewer
		new Setting(containerEl).setName(t().sViewer).setHeading();
		if (Platform.isDesktopApp) {
			new Setting(containerEl)
				.setName(t().sNoteFolder)
				.setDesc(t().sNoteFolderDesc)
				.addText((tx) => {
					tx.inputEl.style.width = "100%";
					tx.setPlaceholder("/Users/me/Supernote/Note")
						.setValue(s.noteFolder)
						.onChange(async (v) => {
							s.noteFolder = v.trim();
							await save();
						});
				});
		}
		new Setting(containerEl)
			.setName(t().sRegisterExt)
			.setDesc(t().sRegisterExtDesc)
			.addToggle((tg) =>
				tg.setValue(s.registerNoteExtension).onChange(async (v) => ((s.registerNoteExtension = v), await save())),
			);
	}
}
