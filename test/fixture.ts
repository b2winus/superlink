// Builds a synthetic .snbak (no personal data) for tests.
import { zipSync, strToU8 } from "fflate";

export function makeSnbak(entries: object[], bases: object[] = []): Uint8Array {
	return zipSync({
		"backup/DIGEST/knowledge.json": strToU8(JSON.stringify(entries)),
		"backup/DIGEST/knowledge_bases.json": strToU8(JSON.stringify(bases)),
		"backup/DIGEST/metadata.json": strToU8(JSON.stringify({ backupVersion: 1 })),
	});
}

let n = 0;
export function entry(o: Partial<Record<string, unknown>>): object {
	n++;
	return {
		id: n,
		content: `Highlight ${n}`,
		commentStr: "",
		creationTime: 1700000000000 + n * 1000,
		lastModifiedTime: 1700000000000 + n * 1000,
		knowledgeBaseUniqueAttribute: "",
		metadata: JSON.stringify({
			source_size: 1,
			document_location_data: JSON.stringify([{ chapter: 0, startPosition: n, endPosition: n + 5, page: 1 }]),
			unique_identifier: `uid-${n}`,
		}),
		sourcePage: "1",
		sourcePath: "/storage/X/Document/Book.pdf",
		sourceType: 1,
		state: 0,
		...o,
	};
}
