import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { refreshEffect } from "./highlight";
import type { LexiconLinkerSettings } from "../settings";

export type SmallKanaStyle = "normal" | "smaller" | "colour" | "colour-smaller";

/** Small kana: ぁぃぅぇぉっゃゅょゎゕゖ, their katakana forms, and the Ainu small katakana. */
export const SMALL_KANA = /[ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶㇰ-ㇿ]+/g;

export const SMALL_CLASS = "lexicon-linker-small-kana";

function classes(style: SmallKanaStyle): string {
	const mods = [SMALL_CLASS];
	if (style === "colour" || style === "colour-smaller") mods.push("is-coloured");
	if (style === "smaller" || style === "colour-smaller") mods.push("is-smaller");
	return mods.join(" ");
}

/** Marks small kana in the editor so they're easy to tell from full-size ones. */
export function smallKanaExtension(settings: () => LexiconLinkerSettings) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet = Decoration.none;
			constructor(view: EditorView) {
				this.build(view);
			}
			update(u: ViewUpdate) {
				if (u.docChanged || u.viewportChanged || u.transactions.some((tr) => tr.effects.some((e) => e.is(refreshEffect)))) {
					this.build(u.view);
				}
			}
			build(view: EditorView) {
				const style = settings().smallKana;
				if (style === "normal") {
					this.decorations = Decoration.none;
					return;
				}
				const mark = Decoration.mark({ class: classes(style) });
				const builder = new RangeSetBuilder<Decoration>();
				for (const { from, to } of view.visibleRanges) {
					const text = view.state.doc.sliceString(from, to);
					for (const m of text.matchAll(SMALL_KANA)) builder.add(from + m.index, from + m.index + m[0].length, mark);
				}
				this.decorations = builder.finish();
			}
		},
		{ decorations: (v) => v.decorations },
	);
}

/** The same for reading view. */
export function markSmallKana(el: HTMLElement, style: SmallKanaStyle) {
	if (style === "normal") return;
	const doc = el.ownerDocument;
	const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	const nodes: Text[] = [];
	for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		const t = n as Text;
		if (t.parentElement?.closest("code, pre, ." + SMALL_CLASS)) continue;
		SMALL_KANA.lastIndex = 0;
		if (SMALL_KANA.test(t.data)) nodes.push(t);
	}
	for (const t of nodes) {
		const frag = doc.createDocumentFragment();
		let last = 0;
		for (const m of t.data.matchAll(SMALL_KANA)) {
			if (m.index > last) frag.append(t.data.slice(last, m.index));
			const span = doc.createElement("span");
			span.className = classes(style);
			span.textContent = m[0];
			frag.append(span);
			last = m.index + m[0].length;
		}
		if (last < t.data.length) frag.append(t.data.slice(last));
		t.replaceWith(frag);
	}
}
