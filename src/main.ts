import { Editor, MarkdownView, Menu, Notice, Plugin, TFile, normalizePath, editorInfoField } from "obsidian";
import type { EditorView } from "@codemirror/view";
import type { Text } from "@codemirror/state";
import { DEFAULT_SETTINGS, LexiconLinkerSettings, LexiconLinkerSettingTab } from "./settings";
import { VocabIndex } from "./vocab/index";
import type { Match, Term } from "./vocab/matcher";
import { HighlightPlugin, highlightExtension, refreshEffect, fingerprint, occurrence } from "./editor/highlight";
import { LinkPopover, HOVER_SOURCE } from "./editor/popover";
import { markSmallKana, smallKanaExtension } from "./editor/smallkana";
import { convertRomaji, KanaTarget, looksKatakana, katakanaKey } from "./japanese/romaji";
import { BUILTIN_LOANWORDS } from "./japanese/loanwords";
import { convertRomaja } from "./korean/romaja";

type Target = KanaTarget | "hangul";

const ROMAN_TAIL = /[A-Za-zĀāĪīŪūĒēŌōÂâÎîÛûÊêÔô'’-]+$/;

export default class LexiconLinkerPlugin extends Plugin {
	settings!: LexiconLinkerSettings;
	index!: VocabIndex;
	private views = new Set<HighlightPlugin>();
	private renderedSmallKana = "";
	private highlightPlugin!: ReturnType<typeof highlightExtension>["plugin"];

	async onload() {
		await this.loadSettings();
		this.renderedSmallKana = this.settings.smallKana;
		this.index = new VocabIndex(this.app, () => this.settings.vocabFolder);
		this.index.onChange(() => this.refreshEditors());

		const hl = highlightExtension({
			settings: this.settings,
			index: this.index,
			isExcludedPath: (p) => this.isExcludedPath(p),
			isDismissed: (p, doc, m) => this.isDismissed(p, doc, m),
			openPopover: (view, m) => this.openPopover(view, m),
		}, this.views);
		this.highlightPlugin = hl.plugin;
		this.registerEditorExtension(hl.extension);
		this.registerEditorExtension(smallKanaExtension(() => this.settings));
		this.registerMarkdownPostProcessor((el) => markSmallKana(el, this.settings.smallKana));
		this.registerHoverLinkSource(HOVER_SOURCE, { display: "Lexicon Linker", defaultMod: false });

		this.addCommand({
			id: "convert-to-hiragana",
			name: "Convert romaji to hiragana",
			icon: "languages",
			editorCallback: (editor) => this.convert(editor, "hiragana"),
		});
		this.addCommand({
			id: "convert-to-katakana",
			name: "Convert romaji to katakana",
			icon: "languages",
			editorCallback: (editor) => this.convert(editor, "katakana"),
		});
		this.addCommand({
			id: "convert-to-kana-auto",
			name: "Convert romaji to kana (hiragana or katakana automatically)",
			icon: "languages",
			editorCallback: (editor) => this.convert(editor, "auto"),
		});
		this.addCommand({
			id: "convert-to-hangul",
			name: "Convert romaja to Hangul",
			icon: "languages",
			editorCallback: (editor) => this.convert(editor, "hangul"),
		});
		this.addCommand({
			id: "suggest-link-at-cursor",
			name: "Suggest link for the word at the cursor",
			icon: "link",
			editorCheckCallback: (checking, editor) => {
				const view = this.cmView(editor);
				const inst = view?.plugin(this.highlightPlugin);
				const match = inst?.matchAt(view!.state.selection.main.head);
				if (!match) return false;
				if (!checking) this.openPopover(view!, match)?.focusFirst();
				return true;
			},
		});
		this.addCommand({
			id: "restore-dismissed-in-note",
			name: "Restore dismissed suggestions in this note",
			icon: "rotate-ccw",
			editorCheckCallback: (checking, _editor, ctx) => {
				const path = ctx.file?.path;
				if (!path || !this.settings.dismissed[path]?.length) return false;
				if (!checking) {
					delete this.settings.dismissed[path];
					void this.saveSettings();
					this.refreshEditors();
				}
				return true;
			},
		});
		this.addCommand({
			id: "rebuild-index",
			name: "Rescan vocabulary folder",
			icon: "refresh-cw",
			callback: async () => {
				await this.index.rebuild();
				new Notice(`Lexicon Linker: ${this.index.terms.size} words and forms found.`);
			},
		});

		this.registerEvent(this.app.workspace.on("editor-menu", (menu: Menu, editor: Editor) => {
			if (!editor.somethingSelected()) return;
			const items: [string, Target][] = [
				["Convert to hiragana", "hiragana"], ["Convert to katakana", "katakana"],
				["Convert to kana (auto)", "auto"], ["Convert to Hangul", "hangul"],
			];
			for (const [title, target] of items) {
				menu.addItem((item) => item.setTitle(title).setIcon("languages").setSection("selection")
					.onClick(() => this.convert(editor, target)));
			}
		}));

		this.registerEvent(this.app.workspace.on("active-leaf-change", () => LinkPopover.closeAll()));
		this.registerEvent(this.app.workspace.on("file-open", () => LinkPopover.closeAll()));
		this.registerEvent(this.app.metadataCache.on("changed", (file) => void this.index.update(file)));
		this.registerEvent(this.app.vault.on("delete", (file) => this.index.remove(file.path)));
		this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
			this.index.remove(oldPath);
			void this.index.update(file);
			if (this.settings.dismissed[oldPath]) {
				this.settings.dismissed[file.path] = this.settings.dismissed[oldPath];
				delete this.settings.dismissed[oldPath];
				void this.saveSettings();
			}
		}));

		this.addSettingTab(new LexiconLinkerSettingTab(this.app, this));
		this.app.workspace.onLayoutReady(() => void this.index.rebuild());
	}

	onunload() {
		LinkPopover.closeAll();
		this.index?.destroy();
	}

	async loadSettings() {
		const saved = (await this.loadData()) as Partial<LexiconLinkerSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
		this.settings.dismissed ??= {};
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	applyColor() {
		this.refreshEditors();
	}

	rebuildIndex() {
		void this.index.rebuild();
	}

	refreshEditors() {
		for (const v of this.views) v.view.dispatch({ effects: refreshEffect.of(null) });
		if (this.settings.smallKana !== this.renderedSmallKana) {
			this.renderedSmallKana = this.settings.smallKana;
			for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
				if (leaf.view instanceof MarkdownView) leaf.view.previewMode.rerender(true);
			}
		}
	}

	isExcludedPath(path: string): boolean {
		if (this.index.inFolder(path)) return true;
		return this.settings.excludedFolders.split("\n").map((s) => s.trim()).filter(Boolean)
			.some((f) => {
				const root = normalizePath(f);
				return path === root || path.startsWith(root + "/");
			});
	}

	// ---- dismissing -------------------------------------------------------

	isDismissed(path: string, doc: Text, m: Match): boolean {
		const list = this.settings.dismissed[path];
		if (!list?.length) return false;
		const key = fingerprint(doc, m.from, m.to).key + "\u0001";
		if (!list.some((d) => d.startsWith(key))) return false;
		return list.includes(occurrence(doc, m.from, m.to));
	}

	private dismiss(view: EditorView, m: Match) {
		const path = view.state.field(editorInfoField, false)?.file?.path;
		if (!path) return;
		const id = occurrence(view.state.doc, m.from, m.to);
		const list = (this.settings.dismissed[path] ??= []);
		if (!list.includes(id)) list.push(id);
		void this.saveSettings();
		this.refreshEditors();
	}

	// ---- linking ----------------------------------------------------------

	private openPopover(view: EditorView, m: Match): LinkPopover | undefined {
		const file = view.state.field(editorInfoField, false)?.file;
		if (!file) return;
		return new LinkPopover(this.app, view, m, file.path, {
			link: (term) => this.createLink(view, m, term, file),
			dismiss: () => this.dismiss(view, m),
		}, this.settings.highlightColor);
	}

	private createLink(view: EditorView, m: Match, term: Term, source: TFile) {
		if (view.state.sliceDoc(m.from, m.to) !== m.text) {
			new Notice("The text changed. Click the word again.");
			return;
		}
		const target = this.app.vault.getFileByPath(term.path);
		if (!target) return;
		const link = this.buildLink(target, source.path, term.subpath, m.text);
		view.dispatch({
			changes: { from: m.from, to: m.to, insert: link },
			selection: { anchor: m.from + link.length },
			userEvent: "input.lexicon-linker",
		});
		view.focus();
	}

	buildLink(target: TFile, sourcePath: string, subpath: string | undefined, display: string): string {
		const style = this.settings.linkStyle;
		if (style === "vault") {
			return this.app.fileManager.generateMarkdownLink(target, sourcePath, subpath ? "#" + subpath : undefined, display);
		}
		if (style === "wikilink") {
			const linktext = this.app.metadataCache.fileToLinktext(target, sourcePath, true);
			const full = linktext + (subpath ? "#" + subpath : "");
			return full === display ? `[[${full}]]` : `[[${full}|${display}]]`;
		}
		const linkpath = this.app.metadataCache.fileToLinktext(target, sourcePath, false);
		const enc = (s: string) => s.replace(/[ %()<>[\]^|]/g, (c) => encodeURIComponent(c));
		const withExt = linkpath.endsWith(".md") ? linkpath : linkpath + ".md";
		const escaped = display.replace(/([[\]])/g, "\\$1");
		return `[${escaped}](${enc(withExt)}${subpath ? "#" + enc(subpath) : ""})`;
	}

	// ---- conversion -------------------------------------------------------

	private cmView(editor: Editor): EditorView | undefined {
		// Obsidian's Editor wraps a CodeMirror 6 EditorView
		return (editor as unknown as { cm?: EditorView }).cm;
	}

	private convert(editor: Editor, target: Target) {
		let from = editor.getCursor("from");
		let to = editor.getCursor("to");
		let text = editor.getSelection();
		if (!text) {
			// nothing selected: take the romaji word just before the cursor
			const line = editor.getLine(to.line).slice(0, to.ch);
			const m = line.match(ROMAN_TAIL);
			if (!m) {
				new Notice("Select the text to convert.");
				return;
			}
			text = m[0];
			from = { line: to.line, ch: to.ch - text.length };
		}

		let output: string;
		let skipped: string[];
		let notes: string[];
		if (target === "hangul") {
			const r = convertRomaja(text, { extraWords: this.index.korean });
			output = r.text; skipped = r.skipped; notes = r.notes;
		} else {
			const s = this.settings;
			const extra = new Set<string>([...s.learnedKatakana, ...this.index.katakana]);
			const r = convertRomaji(text, {
				target,
				punctuation: s.jaPunctuation,
				removeSpaces: s.jaRemoveSpaces,
				katakanaLongVowelMark: s.jaLongVowelMark,
				extraKatakana: extra,
				forceHiragana: new Set(s.learnedHiragana),
			});
			output = r.text; skipped = r.skipped; notes = r.notes;
			if (s.jaLearn && target !== "auto") this.learn(text, target, r.katakanaWords, r.hiraganaWords, extra);
		}
		if (output !== text) {
			editor.replaceRange(output, from, to);
			editor.setCursor({ line: from.line, ch: from.ch + output.length });
		}
		const msgs: string[] = [];
		if (skipped.length) msgs.push(`Left unchanged: ${[...new Set(skipped)].join(", ")}`);
		if (notes.length) msgs.push(`Check: ${[...new Set(notes)].join("; ")}`);
		if (msgs.length) new Notice(msgs.join("\n"), 6000);
	}

	/** Remember explicit katakana/hiragana choices so automatic mode gets them right next time. */
	private learn(text: string, target: KanaTarget, kata: string[], hira: string[], known: Set<string>) {
		const words = text.trim().split(/\s+/);
		if (words.length > 3) return; // only learn from short selections (single words)
		const s = this.settings;
		let changed = false;
		if (target === "katakana") {
			for (const k of kata) {
				if (k.length < 2 || BUILTIN_LOANWORDS.has(k) || known.has(k)) continue;
				s.learnedKatakana.push(k);
				s.learnedHiragana = s.learnedHiragana.filter((h) => h !== k);
				changed = true;
			}
		} else if (target === "hiragana") {
			const opts = { target: "auto" as const, punctuation: false, removeSpaces: false, katakanaLongVowelMark: true, extraKatakana: known };
			for (const w of words) {
				const k = katakanaKey(w.replace(/[^A-Za-zĀ-ž'’-]/g, ""));
				if (!k || k.length < 2 || !hira.includes(k)) continue;
				if (!looksKatakana(w, opts) || s.learnedHiragana.includes(k)) continue;
				s.learnedHiragana.push(k);
				s.learnedKatakana = s.learnedKatakana.filter((x) => x !== k);
				changed = true;
			}
		}
		if (changed) void this.saveSettings();
	}
}
