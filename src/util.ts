/** Converts a loosely typed value (from JSON or frontmatter) to a string; objects become "". */
export function str(v: unknown, fallback = ""): string {
	if (typeof v === "string") return v;
	if (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") return String(v);
	return fallback;
}
