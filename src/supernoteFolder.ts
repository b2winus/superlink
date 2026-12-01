import { App, Platform, TFile, TFolder, normalizePath } from "obsidian";
import type { SuperLinkSettings } from "./settings";

/**
 * Where the user's synced Supernote data lives. Usually a folder with the device's
 * Note / Document / EXPORT sub-folders.
 *  - "vault": a folder inside the vault — works on desktop, iPad and phones
 *  - "external": an absolute folder on this computer — desktop only
 */
export type SupernoteRoot = { kind: "vault"; path: string } | { kind: "fs"; path: string };

export function supernoteRoot(s: SuperLinkSettings): SupernoteRoot | null {
	if (s.supernoteLocation === "external" && Platform.isDesktopApp && s.noteFolder) {
		return { kind: "fs", path: s.noteFolder };
	}
	// On mobile an external folder can't be read, so fall back to the vault folder.
	const vault = normalizePath(s.supernoteVaultFolder || "");
	return vault && vault !== "/" ? { kind: "vault", path: vault } : null;
}

/** True when the vault path lies inside `folder` (or `folder` is empty = whole vault). */
export function inVaultFolder(path: string, folder: string): boolean {
	if (!folder) return true;
	return path === folder || path.startsWith(folder.replace(/\/$/, "") + "/");
}

export interface BackupFile {
	kind: "vault" | "fs";
	path: string;
	name: string;
	mtime: number;
	read(): Promise<Uint8Array>;
}

/** Finds Digest backups (.snbak), newest first: in the Supernote folder and anywhere in the vault. */
export function findBackups(app: App, s: SuperLinkSettings): BackupFile[] {
	const out: BackupFile[] = [];
	const root = supernoteRoot(s);
	const mirrorFolder = root?.kind === "fs" && s.mirrorToVault ? s.supernoteVaultFolder : null;
	for (const f of app.vault.getFiles()) {
		if (f.extension.toLowerCase() !== "snbak") continue;
		if (mirrorFolder && inVaultFolder(f.path, mirrorFolder)) continue; // mirrored copy of an external file
		out.push({
			kind: "vault",
			path: f.path,
			name: f.name,
			mtime: f.stat.mtime,
			read: async () => new Uint8Array(await app.vault.readBinary(f)),
		});
	}
	if (root?.kind === "fs") out.push(...scanFsBackups(root.path));
	if (Platform.isDesktopApp && s.backupPath && !out.some((b) => b.path === s.backupPath)) {
		const one = statFs(s.backupPath);
		if (one) out.push(one);
	}
	out.sort((a, b) => b.mtime - a.mtime);
	return out;
}

function statFs(path: string): BackupFile | null {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require("fs") as typeof import("fs");
	try {
		const st = fs.statSync(path);
		if (!st.isFile()) return null;
		return {
			kind: "fs",
			path,
			name: path.split(/[\\/]/).pop() ?? path,
			mtime: st.mtimeMs,
			read: async () => new Uint8Array(fs.readFileSync(path)),
		};
	} catch {
		return null;
	}
}

function scanFsBackups(root: string): BackupFile[] {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require("fs") as typeof import("fs");
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const nodePath = require("path") as typeof import("path");
	const out: BackupFile[] = [];
	const walk = (dir: string, depth: number) => {
		if (depth > 3) return;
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
			else if (/\.snbak$/i.test(e.name)) {
				const b = statFs(full);
				if (b) out.push(b);
			}
		}
	};
	walk(root, 0);
	return out;
}

/** Vault folder exists? (for settings warnings) */
export function vaultFolderExists(app: App, path: string): boolean {
	return app.vault.getAbstractFileByPath(normalizePath(path)) instanceof TFolder;
}

export function isVaultFile(f: unknown): f is TFile {
	return f instanceof TFile;
}
