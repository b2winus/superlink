import { moment } from "obsidian";

/** Converts a loosely typed value (from JSON or frontmatter) to a string; objects become "". */
export function str(v: unknown, fallback = ""): string {
	if (typeof v === "string") return v;
	if (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") return String(v);
	return fallback;
}

type MomentLike = { format(pattern?: string): string; locale(): string };
type MomentFn = ((input?: number) => MomentLike) & { locale(): string };
/** Obsidian's bundled moment, with just the types SuperLink uses. */
const momentFn = moment as unknown as MomentFn;

/** Formats a time (ms, default now) with a moment.js pattern. */
export function formatTime(ms?: number, pattern = "YYYY-MM-DD"): string {
	return momentFn(ms).format(pattern);
}

/** Obsidian's interface language, e.g. "ko", "en", "zh-cn". */
export function appLocale(): string {
	return momentFn.locale();
}
