// One-way copy of Supernote files from a folder outside the vault into the vault folder (desktop only),
// so iPad / phones see them through Obsidian Sync or iCloud. Never deletes anything.

import { App, Platform, TFile, normalizePath } from "obsidian";
import type { SuperLinkSettings } from "./settings";

export interface MirrorResult {
	copied: number;
	updated: number;
	skipped: number;
	errors: number;
}

/** Remembers the source modification time of each copied file (relative path -> mtime). */
export type MirrorManifest = Record<string, number>;

const MIRROR_EXTENSIONS = /\.(note|snbak)$/i;

export function mirrorAvailable(s: SuperLinkSettings): boolean {
	return Platform.isDesktopApp && s.supernoteLocation === "external" && !!s.noteFolder && !!s.supernoteVaultFolder;
}

async function ensureFolder(app: App, path: string): Promise<void> {
	const parts = normalizePath(path).split("/");
	let cur = "";
	for (const p of parts) {
		cur = cur ? `${cur}/${p}` : p;
		if (!app.vault.getAbstractFileByPath(cur)) {
			try {
				await app.vault.createFolder(cur);
			} catch {
				/* created concurrently */
			}
		}
	}
}

export async function mirrorToVault(app: App, s: SuperLinkSettings, manifest: MirrorManifest): Promise<MirrorResult> {
	const result: MirrorResult = { copied: 0, updated: 0, skipped: 0, errors: 0 };
	if (!mirrorAvailable(s)) return result;
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require("fs") as typeof import("fs");
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const nodePath = require("path") as typeof import("path");

	const root = s.noteFolder;
	const files: { full: string; rel: string; mtime: number }[] = [];
	const walk = (dir: string, depth: number) => {
		if (depth > 8 || files.length > 5000) return;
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
			else if (MIRROR_EXTENSIONS.test(e.name)) {
				try {
					const rel = nodePath.relative(root, full).split(nodePath.sep).join("/").normalize("NFC");
					files.push({ full, rel, mtime: fs.statSync(full).mtimeMs });
				} catch {
					/* vanished during scan */
				}
			}
		}
	};
	walk(root, 0);

	const base = normalizePath(s.supernoteVaultFolder);
	for (const f of files) {
		const target = normalizePath(`${base}/${f.rel}`);
		const existing = app.vault.getAbstractFileByPath(target);
		if (existing instanceof TFile && manifest[f.rel] === f.mtime) {
			result.skipped++;
			continue;
		}
		try {
			const buf = fs.readFileSync(f.full);
			const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
			if (existing instanceof TFile) {
				await app.vault.modifyBinary(existing, data);
				result.updated++;
			} else {
				await ensureFolder(app, target.split("/").slice(0, -1).join("/"));
				await app.vault.createBinary(target, data);
				result.copied++;
			}
			manifest[f.rel] = f.mtime;
		} catch (e) {
			console.warn("SuperLink: mirror failed for", f.full, e);
			result.errors++;
		}
	}
	return result;
}
