import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { makeApp, files } from "obsidian";
import { mirrorToVault } from "../src/mirror";
import { loadNodeModules } from "../src/node";
import { DEFAULT_SETTINGS } from "../src/settings";

test("mirrors .note and .snbak into the vault folder, one-way and incrementally", async () => {
	// Electron exposes require on window; give the test the same
	(globalThis as unknown as { window: unknown }).window ??= { require };
	loadNodeModules();
	files.clear();
	const root = mkdtempSync(join(tmpdir(), "sn-"));
	mkdirSync(join(root, "Note", "설교"), { recursive: true });
	mkdirSync(join(root, "EXPORT"));
	writeFileSync(join(root, "Note", "설교", "A.note"), "a1");
	writeFileSync(join(root, "EXPORT", "Supernote_1.snbak"), "zip");
	writeFileSync(join(root, "EXPORT", "ignore.pdf"), "pdf");
	const s = { ...DEFAULT_SETTINGS, supernoteLocation: "external" as const, noteFolder: root, supernoteVaultFolder: "Supernote", mirrorToVault: true };
	const manifest: Record<string, number> = {};
	const app = makeApp();

	assert.deepEqual(await mirrorToVault(app, s, manifest), { copied: 2, updated: 0, skipped: 0, errors: 0 });
	assert.ok(files.has("Supernote/Note/설교/A.note"));
	assert.ok(files.has("Supernote/EXPORT/Supernote_1.snbak"));
	assert.ok(!files.has("Supernote/EXPORT/ignore.pdf"));

	assert.deepEqual(await mirrorToVault(app, s, manifest), { copied: 0, updated: 0, skipped: 2, errors: 0 });

	writeFileSync(join(root, "Note", "설교", "A.note"), "a2");
	const later = new Date(Date.now() + 5000);
	utimesSync(join(root, "Note", "설교", "A.note"), later, later);
	assert.deepEqual(await mirrorToVault(app, s, manifest), { copied: 0, updated: 1, skipped: 1, errors: 0 });
	assert.equal(Buffer.from(files.get("Supernote/Note/설교/A.note") as ArrayBuffer).toString(), "a2");
});
