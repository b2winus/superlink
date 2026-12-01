import { ItemView, Platform, WorkspaceLeaf, setIcon, debounce } from "obsidian";
import { formatTime } from "./util";
import type SuperLinkPlugin from "./main";
import { collectNotes, NoteItem } from "./noteView";
import { t } from "./i18n";

export const VIEW_TYPE_SUPERLINK_LIST = "superlink-note-list";

type SortMode = "name" | "modified";

interface TreeNode {
	name: string;
	folders: Map<string, TreeNode>;
	notes: NoteItem[];
}

/** Sidebar panel listing Supernote notes from the vault and the configured Supernote folder. */
export class SuperLinkNoteListView extends ItemView {
	private items: NoteItem[] = [];
	private query = "";
	private sort: SortMode = "modified";
	private collapsed = new Set<string>();
	private listEl!: HTMLElement;
	private refreshSoon = debounce(() => this.refresh(), 500, true);

	constructor(leaf: WorkspaceLeaf, private plugin: SuperLinkPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_SUPERLINK_LIST;
	}
	getDisplayText(): string {
		return t().listTitle;
	}
	getIcon(): string {
		return "notebook-tabs";
	}

	async onOpen(): Promise<void> {
		const root = this.contentEl;
		root.empty();
		root.addClass("superlink-list");

		const head = root.createDiv("superlink-list-head");
		const search = head.createEl("input", {
			cls: "superlink-list-search",
			attr: { type: "search", placeholder: t().pickNote },
		});
		search.addEventListener("input", () => {
			this.query = search.value.trim().toLowerCase();
			this.render();
		});
		const sortBtn = head.createEl("button", { cls: "clickable-icon", attr: { "aria-label": t().sortToggle } });
		setIcon(sortBtn, "arrow-up-down");
		sortBtn.onclick = () => {
			this.sort = this.sort === "name" ? "modified" : "name";
			this.render();
		};
		const refreshBtn = head.createEl("button", { cls: "clickable-icon", attr: { "aria-label": t().refresh } });
		setIcon(refreshBtn, "refresh-cw");
		refreshBtn.onclick = () => this.refresh();

		this.listEl = root.createDiv("superlink-list-body");

		// keep the list current as vault notes come and go
		const onChange = (f: { path: string }) => {
			if (/\.note$/i.test(f.path)) this.refreshSoon();
		};
		this.registerEvent(this.app.vault.on("create", onChange));
		this.registerEvent(this.app.vault.on("delete", onChange));
		this.registerEvent(this.app.vault.on("rename", onChange));
		// re-scan the external folder now and then (it may be synced by another app)
		if (Platform.isDesktopApp) this.registerInterval(window.setInterval(() => this.refresh(), 60_000));

		this.refresh();
	}

	refresh(): void {
		this.items = collectNotes(this.plugin);
		this.render();
	}

	private render(): void {
		const el = this.listEl;
		el.empty();
		const items = this.items.filter((i) => !this.query || i.label.toLowerCase().includes(this.query));
		if (!this.items.length) {
			el.createDiv({ text: t().noNotesFound, cls: "superlink-list-empty" });
			return;
		}
		if (!items.length) {
			el.createDiv({ text: t().noMatches, cls: "superlink-list-empty" });
			return;
		}

		const groups: [string, NoteItem[]][] = [
			[t().groupFolder, items.filter((i) => i.group === "supernote")],
			[t().groupVault, items.filter((i) => i.group === "vault")],
		];
		for (const [title, group] of groups) {
			if (!group.length) continue;
			if (groups.filter(([, g]) => g.length).length > 1) el.createDiv({ text: title, cls: "superlink-list-group" });
			if (this.query) {
				// flat list while searching
				for (const item of this.sorted(group)) this.renderItem(el, item, item.label, 0);
			} else {
				this.renderTree(el, this.buildTree(group), 0, title);
			}
		}
	}

	private sorted(list: NoteItem[]): NoteItem[] {
		return [...list].sort((a, b) =>
			this.sort === "modified" ? b.mtime - a.mtime : a.label.localeCompare(b.label, "ko"),
		);
	}

	private buildTree(items: NoteItem[]): TreeNode {
		const root: TreeNode = { name: "", folders: new Map(), notes: [] };
		for (const item of items) {
			const parts = item.label.split(/[\\/]/);
			parts.pop();
			let node = root;
			for (const p of parts) {
				let next = node.folders.get(p);
				if (!next) {
					next = { name: p, folders: new Map(), notes: [] };
					node.folders.set(p, next);
				}
				node = next;
			}
			node.notes.push(item);
		}
		return root;
	}

	private renderTree(parent: HTMLElement, node: TreeNode, depth: number, keyPrefix: string): void {
		const folders = [...node.folders.values()].sort((a, b) => a.name.localeCompare(b.name, "ko"));
		for (const f of folders) {
			const key = `${keyPrefix}/${f.name}`;
			const row = parent.createDiv({ cls: "superlink-list-folder" });
			row.setCssStyles({ paddingLeft: `${8 + depth * 14}px` });
			const chevron = row.createSpan({ cls: "superlink-list-chevron" });
			setIcon(chevron, this.collapsed.has(key) ? "chevron-right" : "chevron-down");
			row.createSpan({ text: f.name });
			row.onclick = () => {
				if (this.collapsed.has(key)) this.collapsed.delete(key);
				else this.collapsed.add(key);
				this.render();
			};
			if (!this.collapsed.has(key)) this.renderTree(parent, f, depth + 1, key);
		}
		for (const item of this.sorted(node.notes)) {
			const name = item.label.split(/[\\/]/).pop() ?? item.label;
			this.renderItem(parent, item, name, depth);
		}
	}

	private renderItem(parent: HTMLElement, item: NoteItem, text: string, depth: number): void {
		const row = parent.createDiv({ cls: "superlink-list-item" });
		row.setCssStyles({ paddingLeft: `${8 + depth * 14 + 18}px` });
		const icon = row.createSpan({ cls: "superlink-list-icon" });
		setIcon(icon, "notebook-pen");
		const info = row.createDiv("superlink-list-info");
		info.createDiv({ text: text.replace(/\.note$/i, ""), cls: "superlink-list-name" });
		if (item.mtime) info.createDiv({ text: formatTime(item.mtime, "YYYY-MM-DD HH:mm"), cls: "superlink-list-date" });
		row.onclick = (e) => void this.plugin.openNote(item.source, e.metaKey || e.ctrlKey);
		row.setAttr("title", item.source.path);
	}
}
