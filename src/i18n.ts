import { moment } from "obsidian";

const en = {
	// commands
	cmdImport: "Import highlights from Supernote backup (.snbak)",
	cmdImportLast: "Re-import from last backup file",
	cmdOpenNote: "Open Supernote note in split pane",
	menuOpenInViewer: "Open in SuperLink viewer",
	ribbonImport: "SuperLink: import Supernote highlights",

	// import modal
	importTitle: "Import Supernote highlights",
	chooseFile: "Choose .snbak file…",
	useLastFile: "Use last file",
	howToBackup:
		"On the Supernote: Settings → System → Backup and Restore → ⋮ → Backup → check Digest → Back Up Now. The .snbak file appears in the EXPORT folder.",
	reading: "Reading backup…",
	summary: (h: number, b: number, raw: number) =>
		`${h} highlights in ${b} books` + (raw > h ? ` (${raw - h} duplicates merged)` : ""),
	newCount: (n: number) => (n ? `${n} new` : "up to date"),
	selectAll: "All",
	selectNone: "None",
	selectNew: "Only new",
	filterPlaceholder: "Filter books…",
	importButton: (n: number) => `Import ${n} book(s)`,
	importing: (i: number, n: number) => `Importing ${i}/${n}…`,
	done: (created: number, updated: number, added: number) =>
		`SuperLink: ${added} highlight(s) imported (${created} new note(s), ${updated} updated).`,
	errorRead: "Could not read the backup file",
	desktopOnlyPath: "Reading a file by path is only available on desktop. Use “Choose .snbak file…” instead.",
	noLastFile: "No backup path is set. Set one in SuperLink settings or choose a file.",

	// viewer
	viewerTitle: "Supernote",
	pageOf: (p: number, n: number) => `${p} / ${n}`,
	prev: "Previous page",
	next: "Next page",
	showText: "Recognized text",
	copyText: "Copy text",
	copied: "Copied",
	noText: "No recognized text on this page. Turn on handwriting recognition for this note on the device.",
	rendering: "Rendering…",
	fitWidth: "Fit width",
	noNotesFound: "No .note files found. Add your Supernote folder in SuperLink settings, or put .note files in the vault.",
	pickNote: "Type to search Supernote notes…",
	vaultBadge: "vault",
	folderBadge: "folder",

	// settings
	sImport: "Highlights",
	sLanguage: "Language",
	sLanguageDesc: "Interface language for SuperLink.",
	sFolder: "Highlights folder",
	sFolderDesc: "One note per book is created here.",
	sAttach: "Handwriting image folder",
	sAttachDesc: "Handwritten comments are saved here as cropped PNG images.",
	sBackupPath: "Backup file path (desktop)",
	sBackupPathDesc:
		"Absolute path to a .snbak file, e.g. in a Dropbox/Supernote Cloud synced EXPORT folder. Used by “Re-import from last backup file”. Filled in automatically when you choose a file.",
	sCleanTitles: "Clean up book titles",
	sCleanTitlesDesc: "Remove file extensions, ISBNs and “(Z-Library)” style noise from note titles.",
	sMerge: "Merge duplicate highlights",
	sMergeDesc: "The device often saves the same passage twice (once with a page, once in a Digest category). Merge them into one entry.",
	sFormat: "Highlight format",
	sFormatDesc: "How each highlight is written into the book note.",
	fCallout: "Callout",
	fBlockquote: "Blockquote",
	fPlain: "Plain text",
	fCustom: "Custom template",
	sCalloutType: "Callout type",
	sCalloutTypeDesc: "e.g. quote, note, tip, abstract, cite",
	sCalloutFolded: "Fold callouts",
	sTemplate: "Custom template",
	sTemplateDesc: "Variables: {{text}} {{page}} {{date}} {{category}} {{comment}} {{image}} {{id}}. Lines whose variables are all empty are removed.",
	sShowPage: "Show page number",
	sShowDate: "Show highlight date",
	sShowCategory: "Show Digest category as tag",
	sShowCategoryDesc: "e.g. #supernote/Sermon",
	sDateFormat: "Date format",
	sDateFormatDesc: "Moment.js format, e.g. YYYY-MM-DD",
	sPreview: "Preview",
	sViewer: "Note viewer",
	sNoteFolder: "Supernote folder (desktop)",
	sNoteFolderDesc:
		"Absolute path of your synced Supernote “Note” folder (Supernote Partner, Dropbox, USB copy…). .note files in the vault are always listed too.",
	sRegisterExt: "Open .note files with SuperLink",
	sRegisterExtDesc:
		"Click a .note file in the vault to open it in SuperLink. Turn off if you also use another Supernote plugin that opens .note files. Requires reload.",
	commentLabel: "Note",
	pageLabel: "p.",
};

type Strings = typeof en;

const ko: Strings = {
	cmdImport: "Supernote 백업(.snbak)에서 하일라이트 가져오기",
	cmdImportLast: "마지막 백업 파일에서 다시 가져오기",
	cmdOpenNote: "Supernote 노트를 분할 화면으로 열기",
	menuOpenInViewer: "SuperLink 뷰어로 열기",
	ribbonImport: "SuperLink: Supernote 하일라이트 가져오기",

	importTitle: "Supernote 하일라이트 가져오기",
	chooseFile: ".snbak 파일 선택…",
	useLastFile: "마지막 파일 사용",
	howToBackup:
		"Supernote에서: 설정 → System → Backup and Restore → ⋮ → Backup → Digest 체크 → Back Up Now. EXPORT 폴더에 .snbak 파일이 생깁니다.",
	reading: "백업 파일을 읽는 중…",
	summary: (h, b, raw) => `${b}권의 책, 하일라이트 ${h}개` + (raw > h ? ` (중복 ${raw - h}개 합침)` : ""),
	newCount: (n) => (n ? `새 항목 ${n}개` : "최신 상태"),
	selectAll: "전체",
	selectNone: "선택 해제",
	selectNew: "새 항목만",
	filterPlaceholder: "책 이름으로 찾기…",
	importButton: (n) => `${n}권 가져오기`,
	importing: (i, n) => `가져오는 중 ${i}/${n}…`,
	done: (created, updated, added) =>
		`SuperLink: 하일라이트 ${added}개를 가져왔습니다 (새 노트 ${created}개, 업데이트 ${updated}개).`,
	errorRead: "백업 파일을 읽을 수 없습니다",
	desktopOnlyPath: "경로로 파일 읽기는 데스크톱에서만 됩니다. “.snbak 파일 선택…”을 이용하세요.",
	noLastFile: "백업 파일 경로가 없습니다. SuperLink 설정에서 지정하거나 파일을 선택하세요.",

	viewerTitle: "Supernote",
	pageOf: (p, n) => `${p} / ${n}`,
	prev: "이전 페이지",
	next: "다음 페이지",
	showText: "인식된 텍스트",
	copyText: "텍스트 복사",
	copied: "복사했습니다",
	noText: "이 페이지에는 인식된 텍스트가 없습니다. 기기에서 이 노트의 손글씨 인식을 켜 주세요.",
	rendering: "그리는 중…",
	fitWidth: "너비 맞춤",
	noNotesFound: ".note 파일이 없습니다. SuperLink 설정에서 Supernote 폴더를 지정하거나 보관소에 .note 파일을 넣어 주세요.",
	pickNote: "Supernote 노트 검색…",
	vaultBadge: "보관소",
	folderBadge: "폴더",

	sImport: "하일라이트",
	sLanguage: "언어",
	sLanguageDesc: "SuperLink 화면 언어",
	sFolder: "하일라이트 저장 폴더",
	sFolderDesc: "책마다 노트 하나가 이 폴더에 만들어집니다.",
	sAttach: "손글씨 이미지 폴더",
	sAttachDesc: "손글씨 코멘트를 잘라낸 PNG 이미지로 저장합니다.",
	sBackupPath: "백업 파일 경로 (데스크톱)",
	sBackupPathDesc:
		".snbak 파일의 절대 경로. Dropbox·Supernote Cloud로 동기화되는 EXPORT 폴더를 지정하면 편합니다. “마지막 백업 파일에서 다시 가져오기”에 쓰이며, 파일을 선택하면 자동으로 채워집니다.",
	sCleanTitles: "책 제목 정리",
	sCleanTitlesDesc: "확장자, ISBN, “(Z-Library)” 같은 군더더기를 노트 제목에서 지웁니다.",
	sMerge: "중복 하일라이트 합치기",
	sMergeDesc: "기기는 같은 문장을 두 번 저장하는 경우가 많습니다 (페이지가 있는 하일라이트 + Digest 카테고리 사본). 하나로 합칩니다.",
	sFormat: "하일라이트 형식",
	sFormatDesc: "책 노트에 하일라이트를 적는 방식",
	fCallout: "콜아웃",
	fBlockquote: "인용문",
	fPlain: "일반 텍스트",
	fCustom: "사용자 템플릿",
	sCalloutType: "콜아웃 종류",
	sCalloutTypeDesc: "예: quote, note, tip, abstract, cite",
	sCalloutFolded: "콜아웃 접어두기",
	sTemplate: "사용자 템플릿",
	sTemplateDesc: "변수: {{text}} {{page}} {{date}} {{category}} {{comment}} {{image}} {{id}}. 값이 모두 비어 있는 줄은 지워집니다.",
	sShowPage: "페이지 번호 표시",
	sShowDate: "하일라이트 날짜 표시",
	sShowCategory: "Digest 카테고리를 태그로 표시",
	sShowCategoryDesc: "예: #supernote/Sermon",
	sDateFormat: "날짜 형식",
	sDateFormatDesc: "Moment.js 형식, 예: YYYY-MM-DD",
	sPreview: "미리보기",
	sViewer: "노트 뷰어",
	sNoteFolder: "Supernote 폴더 (데스크톱)",
	sNoteFolderDesc:
		"동기화된 Supernote “Note” 폴더의 절대 경로 (Supernote Partner, Dropbox, USB 복사 등). 보관소 안의 .note 파일은 항상 함께 표시됩니다.",
	sRegisterExt: ".note 파일을 SuperLink로 열기",
	sRegisterExtDesc:
		"보관소의 .note 파일을 클릭하면 SuperLink로 엽니다. .note를 여는 다른 Supernote 플러그인을 함께 쓰면 꺼 두세요. 다시 불러와야 적용됩니다.",
	commentLabel: "메모",
	pageLabel: "p.",
};

export type Lang = "auto" | "ko" | "en";
let current: Strings = en;

export function setLanguage(lang: Lang): void {
	const resolved = lang === "auto" ? (moment.locale().startsWith("ko") ? "ko" : "en") : lang;
	current = resolved === "ko" ? ko : en;
}

export function t(): Strings {
	return current;
}
