// Finds vocabulary words inside text. Pure logic, no Obsidian APIs.

import { KOREAN_PARTICLES } from "../korean/conjugate";

export type Script = "ja" | "ko" | "latin";

export interface Term {
	/** Text as it appears (lower-cased for Latin scripts). */
	key: string;
	/** Path of the vocabulary file. */
	path: string;
	/** Title of the vocabulary file. */
	title: string;
	/** Heading inside the file to link to, without '#'. */
	subpath?: string;
	kind: "title" | "alias" | "reading" | "heading" | "form";
	script: Script;
}

export interface Match {
	from: number;
	to: number;
	text: string;
	terms: Term[];
}

const HANGUL = /[가-힣]/;
const JA = /[぀-ヿ㐀-䶿一-鿿ｦ-ﾟ々]/;
const HIRAGANA = /[ぁ-ゟ]/;
const WORDCHAR = /[\p{L}\p{N}]/u;

export function scriptOf(s: string): Script {
	if (HANGUL.test(s)) return "ko";
	if (JA.test(s)) return "ja";
	return "latin";
}

const KO_ALLOWED = new Set<string>([""]);
for (const a of KOREAN_PARTICLES) {
	KO_ALLOWED.add(a);
	for (const b of KOREAN_PARTICLES) KO_ALLOWED.add(a + b);
}

export interface MatchOptions {
	/** Skip one-character kana / Latin words (very noisy). */
	skipSingleKana: boolean;
}

export class TermIndex {
	private byKey = new Map<string, Term[]>();
	private byFirst = new Map<string, string[]>();
	private dirty = false;

	clear() {
		this.byKey.clear();
		this.byFirst.clear();
	}

	get size() { return this.byKey.size; }

	add(term: Term) {
		const list = this.byKey.get(term.key);
		if (list) {
			// one entry per file; prefer the most specific (form with subpath, title …)
			const same = list.find((t) => t.path === term.path);
			if (same) {
				if (!same.subpath && term.subpath) same.subpath = term.subpath;
				return;
			}
			list.push(term);
		} else {
			this.byKey.set(term.key, [term]);
			const first = term.key[0];
			const keys = this.byFirst.get(first) ?? [];
			keys.push(term.key);
			this.byFirst.set(first, keys);
		}
		this.dirty = true;
	}

	private finalize() {
		if (!this.dirty) return;
		for (const keys of this.byFirst.values()) keys.sort((a, b) => b.length - a.length);
		this.dirty = false;
	}

	terms(key: string): Term[] | undefined { return this.byKey.get(key); }

	allKeys(): IterableIterator<string> { return this.byKey.keys(); }

	/**
	 * Find matches in `text` (a whole line, or several lines).
	 * `offset` is added to positions. `excluded` ranges (absolute) are skipped.
	 */
	find(text: string, offset: number, opts: MatchOptions, excluded: [number, number][] = []): Match[] {
		this.finalize();
		const out: Match[] = [];
		const lower = text.toLowerCase();
		let segBounds: Set<number> | null = null;
		let lineStart = 0;
		const jaBounds = () => {
			if (segBounds) return segBounds;
			segBounds = new Set<number>();
			const seg = getSegmenter();
			if (!seg) return segBounds;
			for (const s of seg.segment(text)) {
				segBounds.add(s.index);
				segBounds.add(s.index + s.segment.length);
			}
			return segBounds;
		};
		let ex = 0;
		for (let i = 0; i < text.length; i++) {
			const ch = lower[i];
			if (ch === "\n") { lineStart = i + 1; continue; }
			const keys = this.byFirst.get(ch);
			if (!keys) continue;
			const abs = offset + i;
			while (ex < excluded.length && excluded[ex][1] <= abs) ex++;
			if (ex < excluded.length && excluded[ex][0] <= abs && abs < excluded[ex][1]) continue;
			for (const key of keys) {
				if (!lower.startsWith(key, i)) continue;
				const terms = this.byKey.get(key)!;
				const script = terms[0].script;
				const end = i + key.length;
				if (ex < excluded.length && excluded[ex][0] < offset + end) continue;
				if (opts.skipSingleKana && key.length === 1 && script !== "ko" && !/[一-鿿]/.test(key)) continue;
				if (!this.boundaryOk(text, i, end, script, terms, jaBounds, lineStart)) continue;
				out.push({ from: abs, to: offset + end, text: text.slice(i, end), terms });
				i = end - 1;
				break;
			}
		}
		return out;
	}

	private boundaryOk(text: string, start: number, end: number, script: Script, terms: Term[],
		jaBounds: () => Set<number>, _lineStart: number): boolean {
		const before = text[start - 1] ?? "";
		const after = text[end] ?? "";
		if (script === "latin") {
			return !WORDCHAR.test(before) && !WORDCHAR.test(after);
		}
		if (script === "ko") {
			if (HANGUL.test(before)) return false;
			let j = end;
			while (j < text.length && HANGUL.test(text[j])) j++;
			return KO_ALLOWED.has(text.slice(end, j));
		}
		// でした / でしょう are the copula, not で + a form of する
		if (before === "で" && text[start] === "し") return false;
		// Japanese: no spaces, so use the word segmenter to avoid 本 matching inside 日本
		const b = jaBounds();
		if (b.size === 0) return true;
		if (!b.has(start)) return false;
		if (b.has(end) || !after) return true;
		const isForm = terms.some((t) => t.kind === "form");
		return isForm && HIRAGANA.test(after) && HIRAGANA.test(text[end - 1]);
	}
}

let segmenter: Intl.Segmenter | null | undefined;
function getSegmenter(): Intl.Segmenter | null {
	if (segmenter === undefined) {
		try {
			segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl
				? new Intl.Segmenter("ja", { granularity: "word" })
				: null;
		} catch {
			segmenter = null;
		}
	}
	return segmenter;
}
