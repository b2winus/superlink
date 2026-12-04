import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { findSyncFolders, looksLikeSupernoteRoot } from "../src/syncSetup";
import { loadNodeModules, node } from "../src/node";
import { applySyncChoice, migrateSyncChoice, DEFAULT_SETTINGS, type SuperLinkSettings } from "../src/settings";

function nodeMods() {
	(globalThis as unknown as { window: unknown }).window ??= { require };
	loadNodeModules();
	return node()!;
}
const mk = (...p: string[]) => mkdirSync(join(...p), { recursive: true });

test("finds the synced Supernote folder of each service under a home folder", () => {
	const n = nodeMods();
	const home = mkdtempSync(join(tmpdir(), "home-"));
	// Dropbox: ~/Dropbox/Supernote/{Note,EXPORT}
	mk(home, "Dropbox", "Supernote", "Note");
	mk(home, "Dropbox", "Supernote", "EXPORT");
	mk(home, "Dropbox", "Photos", "2025");
	// Google Drive (macOS): ~/Library/CloudStorage/GoogleDrive-me@x.com/내 드라이브/Supernote/{Note,Document}
	mk(home, "Library", "CloudStorage", "GoogleDrive-me@x.com", "내 드라이브", "Supernote", "Note");
	mk(home, "Library", "CloudStorage", "GoogleDrive-me@x.com", "내 드라이브", "Supernote", "Document");
	// OneDrive: ~/Library/CloudStorage/OneDrive-Personal/Apps/Supernote/{EXPORT}
	mk(home, "Library", "CloudStorage", "OneDrive-Personal", "Apps", "Supernote", "EXPORT");
	// Supernote Partner (Windows): ~/AppData/Roaming/com.ratta/supernote_partner/12345/Supernote/{Note,EXPORT,MyStyle}
	for (const d of ["Note", "EXPORT", "MyStyle"]) mk(home, "AppData", "Roaming", "com.ratta", "supernote_partner", "12345", "Supernote", d);

	assert.deepEqual(findSyncFolders(n, "dropbox", "mac", home), [join(home, "Dropbox", "Supernote")]);
	assert.deepEqual(findSyncFolders(n, "gdrive", "mac", home), [join(home, "Library", "CloudStorage", "GoogleDrive-me@x.com", "내 드라이브", "Supernote")]);
	assert.deepEqual(findSyncFolders(n, "onedrive", "mac", home), [join(home, "Library", "CloudStorage", "OneDrive-Personal", "Apps", "Supernote")]);
	assert.deepEqual(findSyncFolders(n, "cloud", "win", home), [join(home, "AppData", "Roaming", "com.ratta", "supernote_partner", "12345", "Supernote")]);
	assert.deepEqual(findSyncFolders(n, "usb", "mac", home), []);
	assert.ok(!looksLikeSupernoteRoot(n, join(home, "Dropbox", "Photos")));
});

test("sync choices decide the folder settings; old settings are carried over", () => {
	const s: SuperLinkSettings = { ...DEFAULT_SETTINGS, noteFolder: "/Users/p/Dropbox/Supernote" };
	s.mobileMethod = "mac";
	applySyncChoice(s);
	assert.equal(s.supernoteLocation, "external");
	assert.equal(s.mirrorToVault, true);
	s.mobileMethod = "pick";
	applySyncChoice(s);
	assert.equal(s.supernoteLocation, "external");
	assert.equal(s.mirrorToVault, false);
	s.mobileMethod = "vault";
	applySyncChoice(s);
	assert.equal(s.supernoteLocation, "vault");

	const old: Partial<SuperLinkSettings> = { supernoteLocation: "external", noteFolder: "/Users/p/Library/CloudStorage/GoogleDrive-x/My Drive/Supernote", mirrorToVault: true };
	const m = { ...DEFAULT_SETTINGS, ...old } as SuperLinkSettings;
	migrateSyncChoice(m, old);
	assert.equal(m.mobileMethod, "mac");
	assert.equal(m.syncService, "gdrive");
	const fresh = { ...DEFAULT_SETTINGS };
	migrateSyncChoice(fresh, {});
	assert.equal(fresh.mobileMethod, "pick");
	assert.equal(fresh.syncService, "");
});
