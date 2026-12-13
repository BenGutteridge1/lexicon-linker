import { AbstractInputSuggest, App, PluginSettingTab, Setting, TFolder, prepareFuzzySearch } from "obsidian";
import type LexiconLinkerPlugin from "./main";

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

export class LexiconLinkerSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: LexiconLinkerPlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		const s = this.plugin.settings;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Vocabulary folder")
			.setDesc("Notes in this folder (and its subfolders) are your words. The note title is the word in dictionary form.")
			.addSearch((search) => {
				search.setPlaceholder("Lexicon").setValue(s.vocabFolder);
				const save = async (v: string) => {
					s.vocabFolder = v.trim().replace(/\/+$/, "");
					await this.plugin.saveSettings();
					this.plugin.rebuildIndex();
				};
				new FolderSuggest(this.app, search.inputEl, save);
				search.onChange(save);
			});

		new Setting(containerEl)
			.setName("Highlight words as you write")
			.setDesc("Mark words from your vocabulary folder with a dotted underline. Click one to link it.")
			.addToggle((t) => t.setValue(s.highlight).onChange(async (v) => {
				s.highlight = v;
				await this.plugin.saveSettings();
				this.plugin.refreshEditors();
			}));

		new Setting(containerEl)
			.setName("Highlight colour")
			.addColorPicker((c) => c.setValue(s.highlightColor).onChange(async (v) => {
				s.highlightColor = v;
				await this.plugin.saveSettings();
				this.plugin.applyColor();
			}))
			.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("Reset").onClick(async () => {
				s.highlightColor = DEFAULT_SETTINGS.highlightColor;
				await this.plugin.saveSettings();
				this.plugin.applyColor();
				this.display();
			}));

		new Setting(containerEl)
			.setName("Link format")
			.addDropdown((d) => d
				.addOption("markdown", "Markdown: [text](path)")
				.addOption("wikilink", "Wikilink: [[path|text]]")
				.addOption("vault", "Same as Obsidian's link setting")
				.setValue(s.linkStyle)
				.onChange(async (v) => {
					s.linkStyle = v as LinkStyle;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName("Ignore one-letter kana words")
			.setDesc("Don't highlight words that are a single kana (like particles). One-kanji words are still found.")
			.addToggle((t) => t.setValue(s.skipSingleKana).onChange(async (v) => {
				s.skipSingleKana = v;
				await this.plugin.saveSettings();
				this.plugin.refreshEditors();
			}));

		new Setting(containerEl)
			.setName("Folders without highlights")
			.setDesc("One folder per line. Notes here are never highlighted (the vocabulary folder never is).")
			.addTextArea((t) => t.setValue(s.excludedFolders).onChange(async (v) => {
				s.excludedFolders = v;
				await this.plugin.saveSettings();
				this.plugin.refreshEditors();
			}));

		const dismissedCount = Object.values(s.dismissed).reduce((n, l) => n + l.length, 0);
		new Setting(containerEl)
			.setName("Dismissed suggestions")
			.setDesc(`${dismissedCount} dismissed in ${Object.keys(s.dismissed).length} notes.`)
			.addButton((b) => b.setButtonText("Restore all").onClick(async () => {
				s.dismissed = {};
				await this.plugin.saveSettings();
				this.plugin.refreshEditors();
				this.display();
			}));

		new Setting(containerEl).setName("Japanese").setHeading();

		new Setting(containerEl)
			.setName("Japanese punctuation")
			.setDesc("Turn . , ? ! after converted words into 。、？！")
			.addToggle((t) => t.setValue(s.jaPunctuation).onChange(async (v) => {
				s.jaPunctuation = v;
				await this.plugin.saveSettings();
			}));

		new Setting(containerEl)
			.setName("Remove spaces between words")
			.addToggle((t) => t.setValue(s.jaRemoveSpaces).onChange(async (v) => {
				s.jaRemoveSpaces = v;
				await this.plugin.saveSettings();
			}));

		new Setting(containerEl)
			.setName("Long vowels in katakana as ー")
			.setDesc("koohii → コーヒー instead of コオヒイ.")
			.addToggle((t) => t.setValue(s.jaLongVowelMark).onChange(async (v) => {
				s.jaLongVowelMark = v;
				await this.plugin.saveSettings();
			}));

		new Setting(containerEl)
			.setName("Learn katakana words")
			.setDesc("When you convert a word with the katakana (or hiragana) command, remember it for automatic conversion.")
			.addToggle((t) => t.setValue(s.jaLearn).onChange(async (v) => {
				s.jaLearn = v;
				await this.plugin.saveSettings();
			}));

		new Setting(containerEl)
			.setName("Katakana words")
			.setDesc("Words automatic conversion writes in katakana, one per line, in katakana. Built-in loanwords and katakana titles in your vocabulary folder are included already.")
			.addTextArea((t) => {
				t.setValue(s.learnedKatakana.join("\n")).onChange(async (v) => {
					s.learnedKatakana = v.split(/\s+/).filter(Boolean);
					await this.plugin.saveSettings();
				});
				t.inputEl.rows = 5;
			});

		new Setting(containerEl)
			.setName("Always hiragana")
			.setDesc("Words automatic conversion keeps in hiragana even if they look like loanwords. One per line, in katakana.")
			.addTextArea((t) => {
				t.setValue(s.learnedHiragana.join("\n")).onChange(async (v) => {
					s.learnedHiragana = v.split(/\s+/).filter(Boolean);
					await this.plugin.saveSettings();
				});
				t.inputEl.rows = 3;
			});
	}
}
