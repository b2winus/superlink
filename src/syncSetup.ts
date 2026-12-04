import type { NodeModules } from "./node";

/** How the Supernote device syncs its files. */
export type SyncService = "dropbox" | "gdrive" | "onedrive" | "cloud" | "usb";
export const SYNC_SERVICES: SyncService[] = ["dropbox", "gdrive", "onedrive", "cloud", "usb"];

/** How iPad and phones (which can't read folders outside the vault) get the files. */
export type MobileMethod = "mac" | "shortcut" | "pick" | "vault";
export const MOBILE_METHODS: MobileMethod[] = ["mac", "shortcut", "pick", "vault"];

/** Folders the Supernote creates at its root (and syncs with the same names). */
const ROOT_MARKERS = ["note", "document", "export", "mystyle", "screenshot", "inbox"];

/** Does this folder look like the root of a synced Supernote (Note, EXPORT, Document…)? */
export function looksLikeSupernoteRoot(n: NodeModules, dir: string): boolean {
	let names: string[];
	try {
		names = n.fs
			.readdirSync(dir, { withFileTypes: true })
			.filter((e) => e.isDirectory())
			.map((e) => e.name.toLowerCase());
	} catch {
		return false;
	}
	const markers = names.filter((x) => ROOT_MARKERS.includes(x)).length;
	return markers >= 2 || (markers >= 1 && /supernote/i.test(n.path.basename(dir)));
}

function children(n: NodeModules, dir: string, match: (name: string) => boolean): string[] {
	try {
		return n.fs
			.readdirSync(dir, { withFileTypes: true })
			.filter((e) => (e.isDirectory() || e.isSymbolicLink()) && match(e.name))
			.map((e) => n.path.join(dir, e.name));
	} catch {
		return [];
	}
}

function exists(n: NodeModules, p: string): boolean {
	try {
		return n.fs.statSync(p).isDirectory();
	} catch {
		return false;
	}
}

/** Where each service usually keeps its files on this computer (folders to search under). */
export function searchBases(n: NodeModules, service: SyncService, os: "mac" | "win" | "linux", home = n.os.homedir()): string[] {
	const j = (...p: string[]) => n.path.join(home, ...p);
	const cloudStorage = j("Library", "CloudStorage");
	const starts = (prefix: string) => (name: string) => name.toLowerCase().startsWith(prefix.toLowerCase());
	// Google Drive for desktop on Windows mounts as a drive letter holding "My Drive" (or its translation)
	const myDrive = (name: string) => /drive|드라이브|云端硬盘|雲端硬碟|マイドライブ/i.test(name);
	const driveLetters =
		os === "win" ? "DEFGHIJKLMNOPQRSTUVWXYZ".split("").flatMap((l) => children(n, `${l}:\\`, myDrive)) : [];
	let bases: string[] = [];
	switch (service) {
		case "dropbox":
			bases = [j("Dropbox"), ...children(n, home, starts("Dropbox (")), ...children(n, cloudStorage, starts("Dropbox"))];
			break;
		case "gdrive": {
			const accounts = [...children(n, cloudStorage, starts("GoogleDrive")), j("Google Drive")];
			// "My Drive" / "내 드라이브" / "我的云端硬盘" … sit one level down
			bases = [...accounts.flatMap((a) => [a, ...children(n, a, (x) => !x.startsWith("."))]), ...driveLetters];
			break;
		}
		case "onedrive":
			bases = [...children(n, cloudStorage, starts("OneDrive")), ...children(n, home, starts("OneDrive"))];
			break;
		case "cloud":
			// Supernote Partner (desktop) keeps synced files under <app data>/com.ratta/supernote_partner/<account>/Supernote
			bases = [
				j("Library", "Application Support", "com.ratta", "supernote_partner"),
				...children(n, j("Library", "Containers"), (x) => /ratta|supernote/i.test(x)).map((c) =>
					n.path.join(c, "Data", "Library", "Application Support", "com.ratta", "supernote_partner"),
				),
				j("AppData", "Roaming", "com.ratta", "supernote_partner"),
				j(".config", "com.ratta", "supernote_partner"),
			];
			break;
		case "usb":
			bases = [];
	}
	return [...new Set(bases)].filter((b) => exists(n, b));
}

/**
 * Looks for synced Supernote folders (a folder holding Note / EXPORT / Document …) under the usual
 * places of a sync service. Breadth-first, a few levels deep, and bounded so it stays quick.
 */
export function findSyncFolders(n: NodeModules, service: SyncService, os: "mac" | "win" | "linux", home?: string): string[] {
	const found: string[] = [];
	const seen = new Set<string>();
	let budget = 4000;
	const queue: { dir: string; depth: number }[] = searchBases(n, service, os, home).map((dir) => ({ dir, depth: 0 }));
	while (queue.length && budget-- > 0) {
		const { dir, depth } = queue.shift()!;
		if (seen.has(dir)) continue;
		seen.add(dir);
		if (looksLikeSupernoteRoot(n, dir)) {
			found.push(dir);
			continue; // don't look inside a Supernote folder
		}
		if (depth >= 3) continue;
		for (const c of children(n, dir, (x) => !x.startsWith(".") && x !== "node_modules")) queue.push({ dir: c, depth: depth + 1 });
	}
	return found;
}
