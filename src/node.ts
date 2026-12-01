import { Platform } from "obsidian";

/**
 * Node.js modules for desktop-only features (folders outside the vault, mirroring, Apple text
 * recognition). They are loaded once with dynamic import() when the plugin starts on desktop, and
 * never on mobile, so the rest of the code can use them synchronously after checking `node()`.
 */
export interface NodeModules {
	fs: typeof import("fs");
	path: typeof import("path");
	os: typeof import("os");
	childProcess: typeof import("child_process");
}

let loaded: NodeModules | null = null;

export async function loadNodeModules(): Promise<void> {
	if (loaded || !Platform.isDesktopApp) return;
	const [fs, path, os, childProcess] = await Promise.all([
		import("fs"),
		import("path"),
		import("os"),
		import("child_process"),
	]);
	loaded = { fs, path, os, childProcess };
}

/** The Node modules on desktop, or null on mobile (or before the plugin finished loading). */
export function node(): NodeModules | null {
	return loaded;
}
