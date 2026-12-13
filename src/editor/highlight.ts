import { RangeSetBuilder, StateEffect, Text } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { editorInfoField } from "obsidian";
import type { Match } from "../vocab/matcher";
import type { VocabIndex } from "../vocab/index";
import type { LexiconLinkerSettings } from "../settings";

export const refreshEffect = StateEffect.define<null>();

export interface HighlightHost {
	settings: LexiconLinkerSettings;
	index: VocabIndex;
	isExcludedPath(path: string): boolean;
	isDismissed(path: string, doc: Text, match: Match): boolean;
	openPopover(view: EditorView, match: Match): void;
}

// Syntax nodes we never highlight inside: code, links, URLs, frontmatter, maths, comments, HTML, tags.
const EXCLUDE = /code|link|url|frontmatter|math|comment|html|hashtag|barelink|footref|escape/i;

export const CLASS = "lexicon-linker-word";
const mark = Decoration.mark({ class: CLASS });

export class HighlightPlugin {
	decorations: DecorationSet = Decoration.none;
	matches: Match[] = [];

	constructor(private host: HighlightHost, public view: EditorView, private registry: Set<HighlightPlugin>) {
		registry.add(this);
		this.build();
	}

	update(u: ViewUpdate) {
		if (u.docChanged || u.viewportChanged || u.transactions.some((tr) => tr.effects.some((e) => e.is(refreshEffect)))) {
			this.build();
		}
	}

	destroy() {
		this.registry.delete(this);
	}

	matchAt(pos: number): Match | undefined {
		return this.matches.find((m) => m.from <= pos && pos <= m.to);
	}

	private build() {
		const { view, host } = this;
		view.dom.setCssProps({ "--lexicon-linker-color": host.settings.highlightColor });
		const path = view.state.field(editorInfoField, false)?.file?.path;
		if (!host.settings.highlight || !path || host.isExcludedPath(path) || host.index.terms.size === 0) {
			this.decorations = Decoration.none;
			this.matches = [];
			return;
		}
		const doc = view.state.doc;
		const tree = syntaxTree(view.state);
		const builder = new RangeSetBuilder<Decoration>();
		const matches: Match[] = [];
		let done = -1;
		for (const { from, to } of view.visibleRanges) {
			const startLine = doc.lineAt(Math.max(from, done + 1));
			const endLine = doc.lineAt(to);
			if (startLine.from <= done) continue;
			done = endLine.to;
			const excluded: [number, number][] = [];
			tree.iterate({
				from: startLine.from,
				to: endLine.to,
				enter: (node) => {
					if (EXCLUDE.test(node.name)) {
						excluded.push([node.from, node.to]);
						return false;
					}
				},
			});
			excluded.sort((a, b) => a[0] - b[0]);
			const text = doc.sliceString(startLine.from, endLine.to);
			for (const m of host.index.terms.find(text, startLine.from, { skipSingleKana: host.settings.skipSingleKana }, excluded)) {
				const terms = m.terms.filter((t) => t.path !== path);
				if (!terms.length) continue;
				const match = { ...m, terms };
				if (host.isDismissed(path, doc, match)) continue;
				matches.push(match);
				builder.add(m.from, m.to, mark);
			}
		}
		this.decorations = builder.finish();
		this.matches = matches;
	}
}

export function highlightExtension(host: HighlightHost, registry: Set<HighlightPlugin>) {
	const plugin = ViewPlugin.define((view) => new HighlightPlugin(host, view, registry), {
		decorations: (v) => v.decorations,
	});
	const clicks = EditorView.domEventHandlers({
		click(event, view) {
			const target = event.target as HTMLElement | null;
			const el = target?.closest?.("." + CLASS);
			if (!el) return false;
			const inst = view.plugin(plugin);
			if (!inst) return false;
			const pos = view.posAtDOM(el);
			const match = inst.matchAt(pos);
			if (match) host.openPopover(view, match);
			return false;
		},
	});
	return { extension: [plugin, clicks], plugin };
}

/** Text that identifies one occurrence of a word: the word plus a little context on each side. */
export function fingerprint(doc: Text, from: number, to: number): { key: string; needle: string; before: number } {
	const line = doc.lineAt(from);
	const start = Math.max(line.from, from - 12);
	const endLine = doc.lineAt(to);
	const end = Math.min(endLine.to, to + 12);
	const before = doc.sliceString(start, from);
	const word = doc.sliceString(from, to);
	const after = doc.sliceString(to, end);
	return { key: `${before}\u0001${word}\u0001${after}`, needle: before + word + after, before: before.length };
}

/** Index of this occurrence among identical-looking ones earlier in the note. */
export function occurrence(doc: Text, from: number, to: number): string {
	const fp = fingerprint(doc, from, to);
	const head = doc.sliceString(0, from - fp.before);
	let n = 0;
	let i = head.indexOf(fp.needle);
	while (i !== -1) {
		n++;
		i = head.indexOf(fp.needle, i + 1);
	}
	return `${fp.key}\u0001${n}`;
}
