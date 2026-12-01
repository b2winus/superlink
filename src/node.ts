import { Platform } from "obsidian";

/**
 * Node.js modules for desktop-only features (folders outside the vault, mirroring, Apple text
 * recognition). They are loaded once with Electron's require when the plugin starts on desktop, and
 * never on mobile, so the rest of the code can use them synchronously after checking `node()`.
 *
 * The types below describe only what SuperLink uses, so the plugin type-checks the same way with
 * or without @types/node (the community review checks it without).
 */
export interface FileStats {
	mtimeMs: number;
	size: number;
	isDirectory(): boolean;
	isFile(): boolean;
}

export interface DirEntry {
	name: string;
	isDirectory(): boolean;
	isFile(): boolean;
	isSymbolicLink(): boolean;
}

export interface NodeFs {
	statSync(path: string): FileStats;
	existsSync(path: string): boolean;
	readFileSync(path: string): Uint8Array;
	readFileSync(path: string, encoding: "utf8"): string;
	readdirSync(path: string, options: { withFileTypes: true }): DirEntry[];
	mkdirSync(path: string, options?: { recursive?: boolean }): unknown;
	writeFileSync(path: string, data: string | Uint8Array): void;
	unlinkSync(path: string): void;
}

export interface NodePath {
	sep: string;
	join(...parts: string[]): string;
	dirname(path: string): string;
	basename(path: string): string;
	relative(from: string, to: string): string;
	normalize(path: string): string;
}

export interface NodeOs {
	homedir(): string;
	tmpdir(): string;
}

export interface NodeChildProcess {
	execFile(
		file: string,
		args: string[],
		options: { timeout?: number; maxBuffer?: number },
		callback: (error: Error | null, stdout: string, stderr: string) => void,
	): unknown;
}

export interface NodeModules {
	fs: NodeFs;
	path: NodePath;
	os: NodeOs;
	childProcess: NodeChildProcess;
}

let loaded: NodeModules | null = null;

export function loadNodeModules(): void {
	if (loaded) return;
	if (Platform.isDesktopApp) {
		// Electron's renderer exposes Node's require on window (desktop app only)
		const nodeRequire = (window as unknown as { require?: (id: string) => unknown }).require;
		if (!nodeRequire) return;
		loaded = {
			fs: nodeRequire("fs") as NodeFs,
			path: nodeRequire("path") as NodePath,
			os: nodeRequire("os") as NodeOs,
			childProcess: nodeRequire("child_process") as NodeChildProcess,
		};
	}
}

/** The Node modules on desktop, or null on mobile (or before the plugin finished loading). */
export function node(): NodeModules | null {
	return loaded;
}
