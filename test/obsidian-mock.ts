// Minimal in-memory Obsidian mock for importer tests.
export class TAbstractFile { constructor(public path: string) {} }
export class TFile extends TAbstractFile { get extension() { return this.path.split(".").pop()!; } get basename(){return this.path.split("/").pop()!.replace(/\.[^.]+$/,"");} }
export class TFolder extends TAbstractFile {}
export const normalizePath = (p: string) => p.replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
const m = (ms?: number) => { const d = ms === undefined ? new Date() : new Date(ms); return { format: (_f: string) => d.toISOString().slice(0, 10) }; };
(m as any).locale = () => "ko";
export const moment = m as any;
export class Notice { constructor(_: string) {} setMessage() {} hide() {} }
export const files = new Map<string, string | ArrayBuffer>();
const objs = new Map<string, TAbstractFile>();
function fm(text: string) { const mt = /^---\n([\s\S]*?)\n---/.exec(text); if (!mt) return undefined; const o: any = {}; for (const l of mt[1].split("\n")) { const k = /^(\w+): (.*)$/.exec(l); if (k) { try { o[k[1]] = JSON.parse(k[2]); } catch { o[k[1]] = k[2]; } } } return o; }
export function makeApp() {
  const vault = {
    getFiles: () => [...objs.values()].filter((f) => f instanceof TFile) as TFile[],
    readBinary: async (f: TFile) => files.get(f.path) as ArrayBuffer,
    getMarkdownFiles: () => [...objs.values()].filter((f) => f instanceof TFile && f.path.endsWith(".md")) as TFile[],
    getAbstractFileByPath: (p: string) => objs.get(p) ?? null,
    createFolder: async (p: string) => { objs.set(p, new TFolder(p)); },
    create: async (p: string, c: string) => { if (objs.has(p)) throw new Error("exists " + p); const f = new TFile(p); objs.set(p, f); files.set(p, c); return f; },
    createBinary: async (p: string, c: ArrayBuffer) => { const f = new TFile(p); objs.set(p, f); files.set(p, c); return f; },
    modifyBinary: async (f: TFile, c: ArrayBuffer) => { files.set(f.path, c); },
    read: async (f: TFile) => files.get(f.path) as string,
    cachedRead: async (f: TFile) => files.get(f.path) as string,
    process: async (f: TFile, fn: (s: string) => string) => { files.set(f.path, fn(files.get(f.path) as string)); },
  };
  const metadataCache = { getFileCache: (f: TFile) => ({ frontmatter: fm(files.get(f.path) as string) }) };
  const fileManager = { processFrontMatter: async (f: TFile, fn: (o: any) => void) => {
    const text = files.get(f.path) as string; const o = fm(text) ?? {}; fn(o);
    let out = text;
    for (const [k, v] of Object.entries(o)) {
      const re = new RegExp(`^${k}: .*$`, "m"); const line = `${k}: ${typeof v === "string" ? JSON.stringify(v) : Array.isArray(v) ? JSON.stringify(v) : v}`;
      out = re.test(out) ? out.replace(re, line) : out.replace(/^---\n/, `---\n${line}\n`);
    }
    files.set(f.path, out);
  } };
  return { vault, metadataCache, fileManager } as any;
}
export const Platform = { isDesktopApp: true };
export class PluginSettingTab {}
export class Setting {}
export type App = any;
export const arrayBufferToBase64 = (b: ArrayBuffer) => Buffer.from(b).toString("base64");
export const requestUrl = async () => { throw new Error("network disabled in tests"); };
export class AbstractInputSuggest {}
export class TFolderMock {}
export const requireApiVersion = () => true;
export class Menu { addItem(): this { return this; } addSeparator(): this { return this; } showAtMouseEvent(): void {} }
