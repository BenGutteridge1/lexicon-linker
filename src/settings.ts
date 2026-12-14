import { AbstractInputSuggest, App, PluginSettingTab, Setting, TFolder, prepareFuzzySearch, requireApiVersion } from "obsidian";
import type { SettingDefinition, SettingDefinitionItem } from "obsidian";
import type LexiconLinkerPlugin from "./main";
import type { SmallKanaStyle } from "./editor/smallkana";

export type LinkStyle = "markdown" | "wikilink" | "vault";

export interface LexiconLinkerSettings {
	vocabFolder: string;
	highlight: boolean;
	highlightColor: string;
	linkStyle: LinkStyle;
	skipSingleKana: boolean;
	excludedFolders: string;
	jaPunctuation: boolean;
	jaRemoveSpaces: boolean;
	jaLongVowelMark: boolean;
	jaLearn: boolean;
	smallKana: SmallKanaStyle;
	learnedKatakana: string[];
	learnedHiragana: string[];
	/** Per-note dismissed suggestions: path → fingerprints. */
	dismissed: Record<string, string[]>;
}

export const DEFAULT_SETTINGS: LexiconLinkerSettings = {
	vocabFolder: "Lexicon",
	highlight: true,
	highlightColor: "#D7A322",
	linkStyle: "markdown",
	skipSingleKana: true,
	excludedFolders: "",
	jaPunctuation: true,
	jaRemoveSpaces: true,
	jaLongVowelMark: true,
	jaLearn: true,
	smallKana: "normal",
	learnedKatakana: [],
	learnedHiragana: [],
	dismissed: {},
};

class FolderSuggest extends AbstractInputSuggest<TFolder> {
	constructor(app: App, private input: HTMLInputElement, private onPick: (path: string) => void) {
		super(app, input);
	}
	getSuggestions(query: string): TFolder[] {
		const match = prepareFuzzySearch(query);
		return this.app.vault.getAllLoadedFiles()
			.filter((f): f is TFolder => f instanceof TFolder && !f.isRoot())
			.filter((f) => !query || match(f.path))
			.slice(0, 50);
	}
	renderSuggestion(folder: TFolder, el: HTMLElement) {
		el.setText(folder.path);
	}
	selectSuggestion(folder: TFolder) {
		this.input.value = folder.path;
		this.onPick(folder.path);
		this.close();
	}
}

type TextKey = "learnedKatakana" | "learnedHiragana";
const LIST_KEYS: TextKey[] = ["learnedKatakana", "learnedHiragana"];

export class LexiconLinkerSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: LexiconLinkerPlugin) {
		super(app, plugin);
	}

	/** Values shown in the controls. Word lists are edited as one word per line. */
	getControlValue(key: string): unknown {
		const s = this.plugin.settings as unknown as Record<string, unknown>;
		if ((LIST_KEYS as string[]).includes(key)) return (s[key] as string[]).join("\n");
		return s[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const s = this.plugin.settings as unknown as Record<string, unknown>;
		if ((LIST_KEYS as string[]).includes(key)) s[key] = String(value).split(/\s+/).filter(Boolean);
		else if (key === "vocabFolder") s[key] = String(value).trim().replace(/\/+$/, "");
		else s[key] = value;
		await this.plugin.saveSettings();
		if (key === "vocabFolder") this.plugin.rebuildIndex();
		else if (key === "highlight" || key === "skipSingleKana" || key === "excludedFolders" || key === "smallKana") this.plugin.refreshEditors();
		else if (key === "highlightColor") this.plugin.applyColor();
	}

	private resetColor(): void {
		void this.setControlValue("highlightColor", DEFAULT_SETTINGS.highlightColor).then(() => this.refresh());
	}

	private restoreDismissed(): void {
		this.plugin.settings.dismissed = {};
		void this.plugin.saveSettings().then(() => {
			this.plugin.refreshEditors();
			this.refresh();
		});
	}

	private refresh(): void {
		// Obsidian 1.13+ re-renders from the definitions; older versions use display().
		if (requireApiVersion("1.13.0")) this.update();
		else this.display();
	}

	private general(): SettingDefinition[] {
		const dismissedCount = Object.values(this.plugin.settings.dismissed).reduce((n, l) => n + l.length, 0);
		const dismissedNotes = Object.keys(this.plugin.settings.dismissed).length;
		return [
			{
				name: "Vocabulary folder",
				desc: "Notes in this folder (and its subfolders) are your words. The note title is the word in dictionary form.",
				control: { type: "folder", key: "vocabFolder", placeholder: "Lexicon" },
			},
			{
				name: "Highlight words as you write",
				desc: "Mark words from your vocabulary folder with a dotted underline. Click one to link it.",
				control: { type: "toggle", key: "highlight" },
			},
			{ name: "Highlight colour", control: { type: "color", key: "highlightColor" } },
			{
				name: "Reset highlight colour",
				action: () => this.resetColor(),
				searchable: false,
			},
			{
				name: "Link format",
				control: {
					type: "dropdown",
					key: "linkStyle",
					options: {
						markdown: "Markdown: [text](path)",
						wikilink: "Wikilink: [[path|text]]",
						vault: "Same as Obsidian's link setting",
					},
				},
			},
			{
				name: "Ignore one-letter kana words",
				desc: "Don't highlight words that are a single kana (like particles). One-kanji words are still found.",
				control: { type: "toggle", key: "skipSingleKana" },
			},
			{
				name: "Folders without highlights",
				desc: "One folder per line. Notes here are never highlighted (the vocabulary folder never is).",
				control: { type: "textarea", key: "excludedFolders" },
			},
			{
				name: "Dismissed suggestions",
				desc: `${dismissedCount} dismissed in ${dismissedNotes} notes. Select to restore all.`,
				action: () => this.restoreDismissed(),
				searchable: false,
			},
		];
	}

	private japanese(): SettingDefinition[] {
		return [
			{
				name: "Japanese punctuation",
				desc: "Turn . , ? ! after converted words into 。、？！",
				control: { type: "toggle", key: "jaPunctuation" },
			},
			{ name: "Remove spaces between words", control: { type: "toggle", key: "jaRemoveSpaces" } },
			{
				name: "Long vowels in katakana as ー",
				desc: "koohii → コーヒー instead of コオヒイ.",
				control: { type: "toggle", key: "jaLongVowelMark" },
			},
			{
				name: "Small kana",
				desc: "Make small kana (ゃ ゅ ょ っ ァ ィ …) easier to tell apart from full-size ones. Applies in the editor and reading view.",
				control: {
					type: "dropdown",
					key: "smallKana",
					options: { normal: "As the font draws them", smaller: "Smaller", colour: "Accent colour", "colour-smaller": "Accent colour and smaller" },
				},
			},
			{
				name: "Learn katakana words",
				desc: "When you convert a word with the katakana (or hiragana) command, remember it for automatic conversion.",
				control: { type: "toggle", key: "jaLearn" },
			},
			{
				name: "Katakana words",
				desc: "Words automatic conversion writes in katakana, one per line, in katakana. Built-in loanwords and katakana titles in your vocabulary folder are included already.",
				control: { type: "textarea", key: "learnedKatakana", rows: 5 },
			},
			{
				name: "Always hiragana",
				desc: "Words automatic conversion keeps in hiragana even if they look like loanwords. One per line, in katakana.",
				control: { type: "textarea", key: "learnedHiragana", rows: 3 },
			},
		];
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [...this.general(), { type: "group", heading: "Japanese", items: this.japanese() }];
	}

	/** Fallback for Obsidian versions before 1.13, built from the same definitions. */
	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		this.renderLegacy(this.general());
		new Setting(containerEl).setName("Japanese").setHeading();
		this.renderLegacy(this.japanese());
	}

	private renderLegacy(defs: SettingDefinition[]): void {
		for (const def of defs) {
			const setting = new Setting(this.containerEl).setName(def.name);
			if (typeof def.desc === "string") setting.setDesc(def.desc);
			if (def.action) {
				const run = def.action;
				setting.addButton((b) => b.setButtonText("Run").onClick(() => run(setting.settingEl, 0)));
				continue;
			}
			const c = def.control;
			if (!c) continue;
			const key = c.key;
			const value = this.getControlValue(key);
			const save = (v: unknown) => void this.setControlValue(key, v);
			if (c.type === "toggle") setting.addToggle((t) => t.setValue(value as boolean).onChange(save));
			else if (c.type === "color") setting.addColorPicker((p) => p.setValue(value as string).onChange(save));
			else if (c.type === "dropdown") {
				setting.addDropdown((d) => d.addOptions(c.options).setValue(value as string).onChange(save));
			} else if (c.type === "textarea") {
				setting.addTextArea((t) => {
					t.setValue(value as string).onChange(save);
					if (c.rows) t.inputEl.rows = c.rows;
				});
			} else if (c.type === "folder") {
				setting.addSearch((search) => {
					search.setPlaceholder(c.placeholder ?? "").setValue(value as string);
					new FolderSuggest(this.app, search.inputEl, save);
					search.onChange(save);
				});
			}
		}
	}
}
