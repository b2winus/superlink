// Bookdrop's API (app.plugins.plugins.bookdrop.api, version 1): lets SuperLink create a book's
// Bookdrop note when it has none, and mark the book "reading" when its first Highlights arrive.
// If Bookdrop is missing, turned off, or a different API version, these features just stay hidden.

import type { App, TFile } from "obsidian";

export interface BookdropApi {
	version: 1;
	isBookNote(file: TFile): boolean;
	findBookNote(q: { isbn?: string; calibreUuid?: string; title?: string }): TFile | null;
	createBookNote(
		q: { isbn?: string; calibreUuid?: string; title?: string; author?: string },
		opts?: { open?: boolean },
	): Promise<TFile | null>;
	markReading(file: TFile): Promise<boolean>;
}

export function bookdropApi(app: App): BookdropApi | null {
	const plugins = (app as unknown as { plugins?: { plugins?: Record<string, { api?: unknown } | undefined> } }).plugins?.plugins;
	const api = plugins?.["bookdrop"]?.api as Partial<BookdropApi> | undefined;
	if (!api || api.version !== 1 || typeof api.createBookNote !== "function" || typeof api.markReading !== "function") return null;
	return api as BookdropApi;
}
