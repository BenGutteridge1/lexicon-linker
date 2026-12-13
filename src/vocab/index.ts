import { App, TAbstractFile, TFile, normalizePath } from "obsidian";
import { TermIndex, Term } from "./matcher";
import { termsForNote, NoteInfo } from "./entry";
import { isKatakana } from "../japanese/kana";

/** Keeps the terms of every note in the vocabulary folder up to date. */
export class VocabIndex {
	readonly terms = new TermIndex();
	/** Katakana titles, for automatic romaji conversion. */
	readonly katakana = new Set<string>();
	/** Korean words and their forms, for romaja conversion. */
	readonly korean = new Set<string>();
	private perFile = new Map<string, Term[]>();
	private version = 0;
	private listeners: (() => void)[] = [];
	private rebuildTimer: number | null = null;

	constructor(private app: App, private folder: () => string) {}

	get revision() { return this.version; }

	onChange(fn: () => void) { this.listeners.push(fn); }

	inFolder(path: string): boolean {
		const f = this.folder();
		if (!f) return false;
		const root = normalizePath(f);
		return path === root || path.startsWith(root + "/");
	}

	async rebuild() {
		this.perFile.clear();
		const files = this.app.vault.getMarkdownFiles().filter((f) => this.inFolder(f.path));
		await Promise.all(files.map((f) => this.readFile(f, false)));
		this.recompute();
	}

	/** Re-read one file (on create/modify). */
	async update(file: TAbstractFile) {
		if (!(file instanceof TFile) || file.extension !== "md") return;
		if (!this.inFolder(file.path)) return;
		await this.readFile(file, true);
	}

	remove(path: string) {
		if (this.perFile.delete(path)) this.scheduleRecompute();
	}

	private async readFile(file: TFile, recompute: boolean) {
		const content = await this.app.vault.cachedRead(file);
		const cache = this.app.metadataCache.getFileCache(file);
		const fm = cache?.frontmatter ?? {};
		const list = (v: unknown): string[] =>
			Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(/[,、]/).map((s) => s.trim()) : [];
		const info: NoteInfo = {
			path: file.path,
			title: file.basename,
			content: content.replace(/^---\n[\s\S]*?\n---\n?/, (m) => "\n".repeat(m.split("\n").length - 1)),
			aliases: list(fm.aliases ?? fm.alias),
			readings: list(fm.reading ?? fm.readings ?? fm.kana ?? fm.furigana),
			headings: (cache?.headings ?? []).map((h) => ({ text: h.heading, line: h.position.start.line })),
			typeHint: [fm.type, fm["word-type"], fm.pos, fm.class, ...(cache?.tags ?? []).map((t) => t.tag)]
				.filter(Boolean).join(" ") || undefined,
		};
		this.perFile.set(file.path, termsForNote(info));
		if (recompute) this.scheduleRecompute();
	}

	private scheduleRecompute() {
		if (this.rebuildTimer !== null) window.clearTimeout(this.rebuildTimer);
		this.rebuildTimer = window.setTimeout(() => {
			this.rebuildTimer = null;
			this.recompute();
		}, 300);
	}

	private recompute() {
		this.terms.clear();
		this.katakana.clear();
		this.korean.clear();
		for (const list of this.perFile.values()) {
			for (const t of list) {
				this.terms.add(t);
				if (t.script === "ja" && (t.kind === "title" || t.kind === "alias") && isKatakana(t.key)) this.katakana.add(t.key);
				if (t.script === "ko") this.korean.add(t.key);
			}
		}
		this.version++;
		for (const fn of this.listeners) fn();
	}

	destroy() {
		if (this.rebuildTimer !== null) window.clearTimeout(this.rebuildTimer);
	}
}
