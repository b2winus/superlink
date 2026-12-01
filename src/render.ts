// Rendering helpers built on supernote-typescript (Apache-2.0, Brandon Philips).

import { SupernoteX, toImage } from "supernote-typescript";
import { encodePng, Image } from "image-js";

export function parseNote(bytes: Uint8Array): SupernoteX {
	return new SupernoteX(bytes);
}

export async function renderPage(note: SupernoteX, pageNumber: number): Promise<Image> {
	const [img] = await toImage(note, [pageNumber]);
	return img;
}

/** Crops an image to the bounding box of its ink, with padding. Returns null for a blank image. */
export function cropToInk(img: Image, padding = 24): Image | null {
	const raw = img.getRawImage();
	const { width, height, channels } = raw;
	const data = raw.data as ArrayLike<number>;
	const hasAlpha = channels === 4 || channels === 2;
	const max = raw.bitDepth === 16 ? 65535 : 255;
	const threshold = max * 0.92;
	let minX = width, minY = height, maxX = -1, maxY = -1;
	for (let y = 0; y < height; y++) {
		const row = y * width * channels;
		for (let x = 0; x < width; x++) {
			const i = row + x * channels;
			if (hasAlpha && data[i + channels - 1] < max * 0.1) continue; // transparent
			const colorChannels = hasAlpha ? channels - 1 : channels;
			let ink = false;
			for (let c = 0; c < colorChannels; c++) {
				if (data[i + c] < threshold) {
					ink = true;
					break;
				}
			}
			if (!ink) continue;
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
		}
	}
	if (maxX < 0) return null;
	const x0 = Math.max(0, minX - padding);
	const y0 = Math.max(0, minY - padding);
	const x1 = Math.min(width - 1, maxX + padding);
	const y1 = Math.min(height - 1, maxY + padding);
	return img.crop({ origin: { column: x0, row: y0 }, width: x1 - x0 + 1, height: y1 - y0 + 1 });
}

/** Composites onto white so transparent areas don't turn black in dark themes. */
export function flattenWhite(img: Image): Image {
	if (img.colorModel !== "RGBA") return img;
	const src = img.getRawImage().data as ArrayLike<number>;
	const dst = new Uint8Array(img.width * img.height * 3);
	for (let p = 0, q = 0; p < src.length; p += 4, q += 3) {
		const a = src[p + 3] / 255;
		dst[q] = Math.round(src[p] * a + 255 * (1 - a));
		dst[q + 1] = Math.round(src[p + 1] * a + 255 * (1 - a));
		dst[q + 2] = Math.round(src[p + 2] * a + 255 * (1 - a));
	}
	return new Image(img.width, img.height, { colorModel: "RGB", data: dst });
}

export function toPng(img: Image): Uint8Array {
	return encodePng(img);
}

/** Renders a handwritten comment (.mark) to a cropped PNG, or null if it has no ink. */
export async function renderHandwrite(bytes: Uint8Array): Promise<Uint8Array | null> {
	const note = parseNote(bytes);
	if (!note.pages.length) return null;
	const page = flattenWhite(await renderPage(note, 1));
	const cropped = cropToInk(page);
	return cropped ? toPng(cropped) : null;
}

/** Serializes heavy renders so the UI stays responsive (one page at a time). */
let queue: Promise<unknown> = Promise.resolve();
export function enqueue<T>(job: () => Promise<T>): Promise<T> {
	const run = queue.then(
		() =>
			new Promise<T>((resolve, reject) => {
				window.setTimeout(() => {
					job().then(resolve, reject);
				}, 0);
			}),
	);
	queue = run.catch(() => undefined);
	return run;
}

/** Renders a page flattened onto white. */
export async function renderPageWhite(note: SupernoteX, pageNumber: number): Promise<Image> {
	return flattenWhite(await renderPage(note, pageNumber));
}

export function resizeToWidth(img: Image, width: number): Image {
	if (img.width <= width) return img;
	return img.resize({ width, height: Math.round((img.height * width) / img.width) });
}

export function cropRegion(img: Image, rect: [number, number, number, number], padding = 8): Image {
	const x = Math.max(0, rect[0] - padding);
	const y = Math.max(0, rect[1] - padding);
	const w = Math.min(img.width - x, rect[2] + padding * 2);
	const h = Math.min(img.height - y, rect[3] + padding * 2);
	return img.crop({ origin: { column: x, row: y }, width: w, height: h });
}
