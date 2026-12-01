import { App, Notice, Platform, PluginSettingTab, Setting, moment } from "obsidian";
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
	/** Section heading in book notes; empty = "Supernote 하일라이트" / "Supernote highlights" */
	hubHeading: string;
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
	const canvas = document.createElement("canvas");
	canvas.width = 900;
	canvas.height = 140;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = "#fff";
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.fillStyle = "#000";
	ctx.font = "56px 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif";
	ctx.fillText("손글씨 인식 테스트 SuperLink", 30, 90);
	const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/png"));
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

		// ---- Supernote folder (shared by import and viewer)
		new Setting(containerEl).setName(t().sSupernoteFolder).setHeading();
		containerEl.createEl("p", { text: t().sSupernoteFolderIntro, cls: "setting-item-description" });
		new Setting(containerEl)
			.setName(t().sLocation)
			.setDesc(t().sLocationDesc)
			.addDropdown((d) =>
				d
					.addOptions({ vault: t().locVault, external: t().locExternal })
					.setValue(s.supernoteLocation)
					.onChange(async (v) => {
						s.supernoteLocation = v as SuperLinkSettings["supernoteLocation"];
						await save();
						this.plugin.refreshNoteLists();
						this.display();
					}),
			);
		const vaultFolderSetting = new Setting(containerEl)
			.setName(t().sVaultFolder)
			.setDesc(s.supernoteLocation === "vault" ? t().sVaultFolderDesc : t().sVaultFolderFallbackDesc)
			.addText((tx) => {
				const set = async (v: string) => {
					s.supernoteVaultFolder = v.trim().replace(/\/+$/, "");
					await save();
					this.plugin.refreshNoteLists();
				};
				tx.setPlaceholder("Supernote").setValue(s.supernoteVaultFolder).onChange(set);
				new FolderSuggest(this.app, tx.inputEl, (v) => void set(v));
			});
		if (s.supernoteVaultFolder && !vaultFolderExists(this.app, s.supernoteVaultFolder)) {
			vaultFolderSetting.descEl.createDiv({ text: t().folderMissing, cls: "superlink-warning" });
		}
		if (s.supernoteLocation === "external") {
			if (Platform.isDesktopApp) {
				new Setting(containerEl)
					.setName(t().sNoteFolder)
					.setDesc(t().sNoteFolderDesc)
					.addText((tx) => {
						tx.inputEl.style.width = "100%";
						const set = async (v: string) => {
							s.noteFolder = v.trim().replace(/[\\/]+$/, "");
							await save();
							this.plugin.refreshNoteLists();
						};
						tx.setPlaceholder("/Users/me/Dropbox/Supernote").setValue(s.noteFolder).onChange(set);
						new PathSuggest(this.app, tx.inputEl, (v) => void set(v));
					});
				new Setting(containerEl)
					.setName(t().sMirror)
					.setDesc(t().sMirrorDesc)
					.addToggle((tg) =>
						tg.setValue(s.mirrorToVault).onChange(async (v) => {
							s.mirrorToVault = v;
							await save();
							if (v) void this.plugin.runMirror(true);
						}),
					)
					.addButton((b) => b.setButtonText(t().mirrorNow).onClick(() => void this.plugin.runMirror(true)));
			} else {
				containerEl.createEl("p", { text: t().externalOnMobile, cls: "superlink-warning" });
			}
		}

		new Setting(containerEl).setName(t().sImport).setHeading();

		new Setting(containerEl)
			.setName(t().sWriteTo)
			.setDesc(t().sWriteToDesc)
			.addDropdown((d) =>
				d
					.addOptions({ bookNote: t().writeToBookNote, superlink: t().writeToSuperlink })
					.setValue(s.writeTo)
					.onChange(async (v) => {
						s.writeTo = v as SuperLinkSettings["writeTo"];
						await save();
						this.display();
					}),
			);
		if (s.writeTo === "bookNote") {
			new Setting(containerEl)
				.setName(t().sHubHeading)
				.setDesc(t().sHubHeadingDesc)
				.addText((tx) =>
					tx
						.setPlaceholder(t().hubHeadingDefault)
						.setValue(s.hubHeading)
						.onChange(async (v) => {
							s.hubHeading = v.replace(/^#+\s*/, "").trim();
							await save();
						}),
				);
		}

		new Setting(containerEl)
			.setName(t().sFolder)
			.setDesc(s.writeTo === "bookNote" ? t().sFolderDescHub : t().sFolderDesc)
			.addText((tx) => {
				const set = async (v: string) => {
					s.highlightsFolder = v.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.highlightsFolder;
					await save();
				};
				tx.setPlaceholder(DEFAULT_SETTINGS.highlightsFolder).setValue(s.highlightsFolder).onChange(set);
				new FolderSuggest(this.app, tx.inputEl, (v) => void set(v));
			});

		new Setting(containerEl)
			.setName(t().sAttach)
			.setDesc(t().sAttachDesc)
			.addText((tx) => {
				const set = async (v: string) => {
					s.attachmentsFolder = v.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.attachmentsFolder;
					await save();
				};
				tx.setPlaceholder(DEFAULT_SETTINGS.attachmentsFolder).setValue(s.attachmentsFolder).onChange(set);
				new FolderSuggest(this.app, tx.inputEl, (v) => void set(v));
			});

		if (Platform.isDesktopApp) {
			new Setting(containerEl)
				.setName(t().sBackupPath)
				.setDesc(t().sBackupPathDesc)
				.addText((tx) => {
					tx.inputEl.style.width = "100%";
					const set = async (v: string) => {
						s.backupPath = v.trim();
						await save();
					};
					tx.setPlaceholder("/Users/me/Dropbox/Supernote/EXPORT/Supernote_….snbak")
						.setValue(s.backupPath)
						.onChange(set);
					new PathSuggest(this.app, tx.inputEl, (v) => void set(v), [".snbak"]);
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

		// ---- handwriting
		new Setting(containerEl).setName(t().sHandwriting).setHeading();
		new Setting(containerEl)
			.setName(t().sHwMode)
			.setDesc(t().sHwModeDesc)
			.addDropdown((d) =>
				d
					.addOptions({ image: t().hwImage, text: t().hwText, both: t().hwBoth })
					.setValue(s.handwritingMode)
					.onChange(async (v) => {
						s.handwritingMode = v as SuperLinkSettings["handwritingMode"];
						await save();
						this.display();
					}),
			);

		if (s.handwritingMode !== "image") {
			new Setting(containerEl)
				.setName(t().sOcrEngine)
				.setDesc(t().sOcrEngineDesc)
				.addDropdown((d) =>
					d
						.addOptions({ apple: t().ocrApple, claude: t().ocrClaude })
						.setValue(s.ocrEngine)
						.onChange(async (v) => {
							s.ocrEngine = v as OcrEngine;
							await save();
							this.display();
						}),
				);
			if (s.ocrEngine === "apple") {
				if (!appleOcrAvailable()) containerEl.createEl("p", { text: t().ocrAppleUnavailable, cls: "mod-warning superlink-warning" });
				new Setting(containerEl)
					.setName(t().sOcrLangs)
					.setDesc(t().sOcrLangsDesc)
					.addText((tx) =>
						tx.setValue(s.ocrLanguages).onChange(async (v) => {
							s.ocrLanguages = v.replace(/\s+/g, "") || "ko-KR,en-US";
							await save();
						}),
					);
			} else {
				new Setting(containerEl)
					.setName(t().sClaudeKey)
					.setDesc(t().sClaudeKeyDesc)
					.addText((tx) => {
						tx.inputEl.type = "password";
						tx.setPlaceholder("sk-ant-…")
							.setValue(s.claudeApiKey)
							.onChange(async (v) => {
								s.claudeApiKey = v.trim();
								await save();
							});
					});
				new Setting(containerEl).setName(t().sClaudeModel).addText((tx) =>
					tx.setValue(s.claudeModel).onChange(async (v) => {
						s.claudeModel = v.trim() || DEFAULT_SETTINGS.claudeModel;
						await save();
					}),
				);
			}
			new Setting(containerEl)
				.setName(t().sOcrTest)
				.setDesc(t().sOcrTestDesc)
				.addButton((b) =>
					b.setButtonText(t().sOcrTestButton).onClick(async () => {
						b.setDisabled(true);
						try {
							const text = await recognize(await samplePng(), {
								engine: s.ocrEngine,
								languages: s.ocrLanguages,
								claudeApiKey: s.claudeApiKey,
								claudeModel: s.claudeModel,
							});
							new Notice(t().ocrTestResult(text), 8000);
						} catch (e) {
							new Notice(`SuperLink: ${(e as Error).message}`, 10000);
						} finally {
							b.setDisabled(false);
						}
					}),
				);
		}

		// ---- viewer
		new Setting(containerEl).setName(t().sViewer).setHeading();
		new Setting(containerEl)
			.setName(t().sViewerSide)
			.addToggle((tg) => tg.setValue(s.viewerShowSidebar).onChange(async (v) => ((s.viewerShowSidebar = v), await save())));
		new Setting(containerEl)
			.setName(t().sInvert)
			.setDesc(t().sInvertDesc)
			.addDropdown((d) =>
				d
					.addOptions({ auto: t().invertAuto, on: t().invertOn, off: t().invertOff })
					.setValue(s.viewerInvert)
					.onChange(async (v) => {
						s.viewerInvert = v as SuperLinkSettings["viewerInvert"];
						await save();
						this.plugin.refreshViewers();
					}),
			);
		new Setting(containerEl)
			.setName(t().sAutoRefresh)
			.setDesc(t().sAutoRefreshDesc)
			.addToggle((tg) => tg.setValue(s.viewerAutoRefresh).onChange(async (v) => ((s.viewerAutoRefresh = v), await save())));
		new Setting(containerEl)
			.setName(t().sInsertCaption)
			.setDesc(t().sInsertCaptionDesc)
			.addToggle((tg) => tg.setValue(s.insertSourceCaption).onChange(async (v) => ((s.insertSourceCaption = v), await save())));
		new Setting(containerEl)
			.setName(t().sRegisterExt)
			.setDesc(t().sRegisterExtDesc)
			.addToggle((tg) =>
				tg.setValue(s.registerNoteExtension).onChange(async (v) => ((s.registerNoteExtension = v), await save())),
			);
	}
}
