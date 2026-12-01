import { AbstractInputSuggest, App, Platform, TFolder } from "obsidian";

/** Suggests vault folders while typing in a settings text field. */
export class FolderSuggest extends AbstractInputSuggest<string> {
	constructor(app: App, private inputEl: HTMLInputElement, private onPick: (path: string) => void) {
		super(app, inputEl);
	}

	getSuggestions(query: string): string[] {
		const q = query.toLowerCase();
		const folders: string[] = [];
		for (const f of this.app.vault.getAllLoadedFiles()) {
			if (f instanceof TFolder && f.path !== "/" && f.path.toLowerCase().includes(q)) folders.push(f.path);
		}
		folders.sort((a, b) => {
			// folders that start with the query first, then shorter paths
			const sa = a.toLowerCase().startsWith(q) ? 0 : 1;
			const sb = b.toLowerCase().startsWith(q) ? 0 : 1;
			return sa - sb || a.length - b.length || a.localeCompare(b);
		});
		return folders.slice(0, 50);
	}

	renderSuggestion(path: string, el: HTMLElement): void {
		el.setText(path);
	}

	selectSuggestion(path: string): void {
		this.setValue(path);
		this.onPick(path);
		this.close();
	}
}

/**
 * Suggests entries on the computer's file system (desktop only) while typing an absolute path.
 * Lists sub-folders of the folder being typed, and files with one of `extensions` if given.
 */
export class PathSuggest extends AbstractInputSuggest<string> {
	constructor(
		app: App,
		private inputEl: HTMLInputElement,
		private onPick: (path: string) => void,
		private extensions: string[] = [],
	) {
		super(app, inputEl);
	}

	getSuggestions(query: string): string[] {
		if (!Platform.isDesktopApp) return [];
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const fs = require("fs") as typeof import("fs");
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const path = require("path") as typeof import("path");
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const os = require("os") as typeof import("os");

		let input = query || os.homedir() + path.sep;
		if (input.startsWith("~")) input = os.homedir() + input.slice(1);
		const endsWithSep = /[\\/]$/.test(input);
		const dir = endsWithSep ? input : path.dirname(input);
		const prefix = endsWithSep ? "" : path.basename(input).toLowerCase();

		let entries: import("fs").Dirent[] = [];
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			return [];
		}
		const out: string[] = [];
		for (const e of entries) {
			if (e.name.startsWith(".")) continue;
			if (prefix && !e.name.normalize("NFC").toLowerCase().includes(prefix.normalize("NFC"))) continue;
			const full = path.join(dir, e.name);
			let isDir = e.isDirectory();
			if (e.isSymbolicLink()) {
				try {
					isDir = fs.statSync(full).isDirectory();
				} catch {
					continue;
				}
			}
			if (isDir) out.push(full + path.sep);
			else if (this.extensions.some((x) => e.name.toLowerCase().endsWith(x))) out.push(full);
		}
		out.sort((a, b) => a.localeCompare(b));
		return out.slice(0, 100);
	}

	renderSuggestion(p: string, el: HTMLElement): void {
		el.setText(p.normalize("NFC"));
	}

	selectSuggestion(p: string): void {
		this.setValue(p);
		this.onPick(p);
		// keep drilling into folders; close once a file is picked
		if (/[\\/]$/.test(p)) {
			this.inputEl.dispatchEvent(new Event("input"));
		} else {
			this.close();
		}
	}
}
