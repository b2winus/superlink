import { test } from "node:test";
import assert from "node:assert/strict";
import { Platform } from "obsidian";
import { supernoteRoot, inVaultFolder } from "../src/supernoteFolder";
import { DEFAULT_SETTINGS } from "../src/settings";

test("vault folder works everywhere; external folder only on desktop", () => {
	assert.deepEqual(supernoteRoot({ ...DEFAULT_SETTINGS }), { kind: "vault", path: "Supernote" });
	const ext = { ...DEFAULT_SETTINGS, supernoteLocation: "external" as const, noteFolder: "/Users/p/Dropbox/Supernote" };
	(Platform as { isDesktopApp: boolean }).isDesktopApp = true;
	assert.deepEqual(supernoteRoot(ext), { kind: "fs", path: "/Users/p/Dropbox/Supernote" });
	(Platform as { isDesktopApp: boolean }).isDesktopApp = false; // iPad
	assert.deepEqual(supernoteRoot(ext), { kind: "vault", path: "Supernote" });
	(Platform as { isDesktopApp: boolean }).isDesktopApp = true;
	assert.equal(supernoteRoot({ ...DEFAULT_SETTINGS, supernoteVaultFolder: "" }), null);
});

test("inVaultFolder", () => {
	assert.ok(inVaultFolder("Supernote/Note/a.note", "Supernote"));
	assert.ok(!inVaultFolder("Supernote2/a.note", "Supernote"));
	assert.ok(inVaultFolder("x.note", ""));
});
