// Handwriting recognition for Digest comments.
// The device does not recognize handwritten Digest comments (RECOGNTEXT is empty in the .mark),
// so SuperLink offers two engines:
//   - Apple Vision (macOS 13+, offline, free) via osascript/JXA
//   - Claude API (needs the user's API key; most accurate for Korean handwriting)

import { Platform, arrayBufferToBase64, requestUrl } from "obsidian";

export type OcrEngine = "apple" | "claude";

export interface OcrOptions {
	engine: OcrEngine;
	languages: string; // e.g. "ko-KR,en-US"
	claudeApiKey: string;
	claudeModel: string;
}

const JXA_SCRIPT = `
ObjC.import('Foundation');
ObjC.import('Vision');
function run(argv) {
	var url = $.NSURL.fileURLWithPath(argv[0]);
	var handler = $.VNImageRequestHandler.alloc.initWithURLOptions(url, $.NSDictionary.dictionary);
	var req = $.VNRecognizeTextRequest.alloc.init;
	req.setRecognitionLevel(0); // accurate
	req.setUsesLanguageCorrection(true);
	req.setRecognitionLanguages($(argv[1].split(',')));
	var err = Ref();
	if (!handler.performRequestsError($([req]), err)) {
		throw new Error('Vision request failed');
	}
	var results = req.results;
	var lines = [];
	for (var i = 0; i < results.count; i++) {
		var cands = results.objectAtIndex(i).topCandidates(1);
		if (cands.count > 0) lines.push(cands.objectAtIndex(0).string.js);
	}
	return lines.join('\\n');
}
`;

export function appleOcrAvailable(): boolean {
	return Platform.isDesktopApp && Platform.isMacOS;
}

async function appleOcr(png: Uint8Array, languages: string): Promise<string> {
	if (!appleOcrAvailable()) throw new Error("Apple text recognition is only available in Obsidian for macOS.");
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require("fs") as typeof import("fs");
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const os = require("os") as typeof import("os");
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const path = require("path") as typeof import("path");
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const { execFile } = require("child_process") as typeof import("child_process");

	const dir = path.join(os.tmpdir(), "superlink-ocr");
	fs.mkdirSync(dir, { recursive: true });
	const script = path.join(dir, "vision-ocr.js");
	if (!fs.existsSync(script) || fs.readFileSync(script, "utf8") !== JXA_SCRIPT) fs.writeFileSync(script, JXA_SCRIPT);
	const img = path.join(dir, `img-${Date.now()}-${Math.random().toString(36).slice(2)}.png`);
	fs.writeFileSync(img, png);
	try {
		return await new Promise<string>((resolve, reject) => {
			execFile(
				"/usr/bin/osascript",
				["-l", "JavaScript", script, img, languages || "ko-KR,en-US"],
				{ timeout: 60_000, maxBuffer: 1024 * 1024 },
				(error, stdout, stderr) => {
					if (error) reject(new Error((stderr || error.message).trim()));
					else resolve(stdout.trim());
				},
			);
		});
	} finally {
		try {
			fs.unlinkSync(img);
		} catch {
			/* ignore */
		}
	}
}

const CLAUDE_PROMPT =
	"This image is a short handwritten note, mostly in Korean and sometimes in English. " +
	"Transcribe it exactly as written, keeping line breaks. Output only the transcription with no commentary. " +
	"If nothing is legible, output nothing.";

async function claudeOcr(png: Uint8Array, key: string, model: string): Promise<string> {
	if (!key) throw new Error("Claude API key is not set (SuperLink settings).");
	const data = arrayBufferToBase64(png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer);
	const res = await requestUrl({
		url: "https://api.anthropic.com/v1/messages",
		method: "POST",
		throw: false,
		headers: {
			"x-api-key": key,
			"anthropic-version": "2023-06-01",
			"content-type": "application/json",
		},
		body: JSON.stringify({
			model: model || "claude-haiku-5-5",
			max_tokens: 1024,
			messages: [
				{
					role: "user",
					content: [
						{ type: "image", source: { type: "base64", media_type: "image/png", data } },
						{ type: "text", text: CLAUDE_PROMPT },
					],
				},
			],
		}),
	});
	if (res.status >= 400) {
		const msg = (res.json as { error?: { message?: string } })?.error?.message ?? `HTTP ${res.status}`;
		throw new Error(`Claude API: ${msg}`);
	}
	const blocks = (res.json as { content?: { type: string; text?: string }[] }).content ?? [];
	return blocks
		.filter((b) => b.type === "text")
		.map((b) => b.text ?? "")
		.join("")
		.trim();
}

export async function recognize(png: Uint8Array, o: OcrOptions): Promise<string> {
	const text = o.engine === "claude" ? await claudeOcr(png, o.claudeApiKey, o.claudeModel) : await appleOcr(png, o.languages);
	return text.normalize("NFC").trim();
}
