// Romaja (Revised Romanization) → Hangul.
//
// Romanization follows pronunciation, so one romaja word can match several
// spellings (meogeoyo = 먹어요 or 머거요). We enumerate every Hangul spelling
// whose romanization is exactly the input, then pick the one best covered by
// the lexicon (built-in words + your vocabulary folder).

import {
	Syl, compose, decompose, boundary, VOWEL_R, ONSET_R, FINAL_R, O, I_VOWEL, isDoubleCoda,
} from "./hangul";
import { ENGLISH_WORDS, leaveAsEnglish } from "../english";
import { BUILTIN_KOREAN } from "./lexicon";

interface BoundEntry { jong: number; cho: number; iOnly: boolean | null; pen: number; }

const BOUND = new Map<string, BoundEntry[]>();
const addBound = (s: string, e: BoundEntry) => {
	const list = BOUND.get(s) ?? [];
	list.push(e);
	BOUND.set(s, list);
	if (s.includes("r")) {
		const l = s.replace(/r/g, "l");
		const ll = BOUND.get(l) ?? [];
		ll.push(e);
		BOUND.set(l, ll);
	}
};
// How each final is spelled when no sound change applies (the letters of the Hangul).
const SPELLING: string[] = [
	"", "g", "kk", "gs", "n", "nj", "nh", "d", "l", "lg", "lm", "lb", "ls", "lt", "lp", "lh", "m",
	"b", "bs", "s", "ss", "ng", "j", "ch", "k", "t", "p", "h",
];

for (let jong = 0; jong < 28; jong++) {
	for (let cho = 0; cho < 19; cho++) {
		const plain = SPELLING[jong] + ONSET_R[cho];
		// a reading with a sound change (ㄹ+ㄴ → ll) is a little less likely than one without (ㄹ+ㄹ → ll)
		const changed = (s: string) => (s === plain || s === plain.replace(/r/g, "l") ? 0 : 0.3);
		const a = boundary(jong, cho, 0);
		const b = boundary(jong, cho, I_VOWEL);
		if (a === b) addBound(a, { jong, cho, iOnly: null, pen: changed(a) });
		else {
			addBound(a, { jong, cho, iOnly: false, pen: changed(a) });
			addBound(b, { jong, cho, iOnly: true, pen: changed(b) });
		}
	}
}
// Spelling-based input (hapnida, bab-eul, os-i): the Hangul letters as written,
// ignoring sound changes. Used only when nothing else fits as well.
for (let jong = 1; jong < 28; jong++) {
	for (let cho = 0; cho < 19; cho++) {
		const s = SPELLING[jong] + ONSET_R[cho];
		if ((BOUND.get(s) ?? []).some((e) => e.jong === jong && e.cho === cho)) continue;
		addBound(s, { jong, cho, iOnly: null, pen: 1.2 });
	}
}

// Informal: a final written as it sounds at the end of a word, before a vowel or
// consonant without the sound change (hangukeo → 한국어, hapnida → 합니다).
for (let jong = 1; jong < 28; jong++) {
	for (let cho = 0; cho < 19; cho++) {
		const s = FINAL_R[jong] + ONSET_R[cho];
		if ((BOUND.get(s) ?? []).some((e) => e.jong === jong && e.cho === cho)) continue;
		addBound(s, { jong, cho, iOnly: null, pen: 1.2 });
	}
}

// Informal / McCune–Reischauer: k, t, p, ch between syllables for ㄱ, ㄷ, ㅂ, ㅈ (taekwondo)
for (const [s, cho] of [["k", 0], ["t", 3], ["p", 7], ["ch", 12]] as [string, number][]) {
	addBound(s, { jong: 0, cho, iOnly: null, pen: 1.5 });
}

// Written as heard: hakkyo → 학교 (final k + k for ㄱ), meokgesseumnida → 먹겠습니다
// (ㅆ+ㅅ written "ss" once)
for (const jong of [1, 7, 17, 19, 20, 22, 23, 24, 25, 26]) {
	for (const [s, cho] of [["k", 0], ["t", 3], ["p", 7], ["ch", 12], ["s", 9]] as [string, number][]) {
		addBound(FINAL_R[jong] + s, { jong, cho, iOnly: null, pen: 1.5 });
		const sp = SPELLING[jong];
		if (sp.endsWith(s[0])) addBound(sp + s.slice(1), { jong, cho, iOnly: null, pen: 1.2 });
	}
}

// Informal spellings that keep a silent ㅎ: johayo → 좋아요, silheoyo → 싫어요
addBound("h", { jong: 27, cho: O, iOnly: null, pen: 0 });
addBound("nh", { jong: 6, cho: O, iOnly: null, pen: 0 });
addBound("lh", { jong: 15, cho: O, iOnly: null, pen: 0 });

// pronunciation finals (word end)
const FINALS = new Map<string, number[]>();
FINAL_R.forEach((r, jong) => {
	const list = FINALS.get(r) ?? [];
	list.push(jong);
	FINALS.set(r, list);
});

// spelling finals, used before an explicit "-" boundary (iss-eoyo → 있어요)
const SPELL_FINALS: Record<string, number[]> = {
	"": [0], g: [1], k: [1, 24], kk: [2], gs: [3], ks: [3], n: [4], nj: [5], nh: [6], d: [7], t: [25, 7],
	l: [8], r: [8], lg: [9], lm: [10], lb: [11], ls: [12], lt: [13], lp: [14], lh: [15], m: [16],
	b: [17], p: [17, 26], bs: [18], ps: [18], s: [19], ss: [20], ng: [21], j: [22], ch: [23], c: [23], h: [27],
};

const ONSETS: [string, number][] = [];
ONSET_R.forEach((r, cho) => {
	ONSETS.push([r, cho]);
	if (r === "r") ONSETS.push(["l", cho]);
});
const VOWEL_SET = new Set(VOWEL_R);
// [spelling, vowel, penalty]. The extra entries are common informal or McCune–Reischauer
// spellings without breves (pyonji, kkut, hakseng). Their penalty is high enough that they
// only win when they make a word the lexicon or your vocabulary knows.
const ALT_PEN = 3.5;
const VOWELS: [string, number, number][] = [
	...VOWEL_R.map((r, jung) => [r, jung, 0] as [string, number, number]),
	["o", 4, ALT_PEN], ["yo", 6, ALT_PEN], ["u", 18, ALT_PEN], ["e", 1, ALT_PEN], ["wo", 4, ALT_PEN + 1],
];

function codaPenalty(jong: number): number {
	if (jong === 0) return 0;
	if (isDoubleCoda(jong)) return 1.5;
	if ([2, 22, 23, 24, 25, 26, 27].includes(jong)) return 0.7;
	if (jong === 7) return 0.25;
	if (jong === 19 || jong === 20) return 0.1;
	return 0;
}

interface Partial { jong: number; tail: Syl[]; pen: number; }
const CAP = 500;

function parseWord(r: string, spellFinal: boolean): { syls: Syl[]; pen: number }[] {
	const n = r.length;
	const memo = new Map<number, Partial[]>();

	const vowelsAt = (q: number) => VOWELS.filter(([v]) => r.startsWith(v, q));

	const suffix = (p: number): Partial[] => {
		const hit = memo.get(p);
		if (hit) return hit;
		const out: Partial[] = [];
		const rest = r.slice(p);
		// pronunciation finals (bap, ot); spelling finals (bab, os) too, at a cost, except
		// before a hyphen where they're the norm (iss-eoyo)
		const pron = FINALS.get(rest) ?? [];
		for (const jong of pron) out.push({ jong, tail: [], pen: codaPenalty(jong) });
		for (const jong of SPELL_FINALS[rest] ?? []) {
			if (pron.includes(jong)) continue;
			out.push({ jong, tail: [], pen: codaPenalty(jong) + (spellFinal ? 0 : 1.2) });
		}
		for (let q = p; q <= Math.min(n, p + 4); q++) {
			const entries = BOUND.get(r.slice(p, q));
			if (!entries) continue;
			for (const [vr, jung, vpen] of vowelsAt(q)) {
				const isI = jung === I_VOWEL;
				const sub = suffix(q + vr.length);
				if (!sub.length) continue;
				for (const e of entries) {
					if (e.iOnly !== null && e.iOnly !== isI) continue;
					let pen = codaPenalty(e.jong) + e.pen + vpen;
					if (q === p) {
						// "eo" is ㅓ and "wae" is ㅙ, never ㅔ+ㅗ or 와+에: Revised Romanization
						// writes a hyphen when two vowels meet (ga-eul)
						// compare with the whole previous vowel: gyo+e is 교에, not ㄱ+ㅛ+ㅚ
						let prevV = "";
						for (let k = 3; k >= 1; k--) if (k <= p && VOWEL_SET.has(r.slice(p - k, p))) { prevV = r.slice(p - k, p); break; }
						if (prevV && VOWEL_SET.has(prevV + vr)) continue;
						if (e.jong === 0) pen += 0.6;
					}
					if (e.cho === O && e.jong !== 0 && e.jong !== 21) pen += 0.4;
					for (const s of sub) {
						out.push({
							jong: e.jong,
							tail: [{ cho: e.cho, jung, jong: s.jong }, ...s.tail],
							pen: pen + s.pen,
						});
					}
				}
			}
		}
		out.sort((a, b) => a.pen - b.pen);
		const capped = out.slice(0, CAP);
		memo.set(p, capped);
		return capped;
	};

	const results: { syls: Syl[]; pen: number }[] = [];
	// Word-initial k/t/p/ch are also common informal spellings of ㄱ/ㄷ/ㅂ/ㅈ (kimchi, Pusan).
	const starts: [string, number, number][] = ONSETS.map(([o, c]) => [o, c, 0] as [string, number, number]);
	starts.push(["k", 0, 1], ["t", 3, 1], ["p", 7, 1], ["ch", 12, 1]);
	for (const [or, cho, extra] of starts) {
		if (!r.startsWith(or)) continue;
		for (const [vr, jung, vpen] of vowelsAt(or.length)) {
			for (const s of suffix(or.length + vr.length)) {
				results.push({ syls: [{ cho, jung, jong: s.jong }, ...s.tail], pen: s.pen + extra + vpen });
			}
		}
	}
	return results;
}

/** Characters of `word` covered by lexicon words (longest-cover dynamic programme). */
function coverage(word: string, lex: (s: string) => boolean): number {
	const chars = Array.from(word);
	const n = chars.length;
	const syl = chars.map((c) => decompose(c));
	const best = new Array<number>(n + 1).fill(0);
	for (let i = n - 1; i >= 0; i--) {
		best[i] = best[i + 1];
		for (let len = 1; len <= Math.min(8, n - i); len++) {
			const piece = chars.slice(i, i + len).join("");
			// one long known word is better evidence than several short ones (먹었어요 vs 먹어+써요)
			// and a lone syllable (어, 또, 게) is weak evidence on its own
			if (lex(piece)) best[i] = Math.max(best[i], (len === 1 ? 0.6 : len * (1 + 0.2 * (len - 1))) + best[i + len]);
		}
		// grammar patterns on a stem syllable
		const s = syl[i];
		const next = chars.slice(i + 1, i + 3).join("");
		const n1 = syl[i + 1];
		if (s && s.jong === 17 && (next === "니다" || next === "니까")) best[i] = Math.max(best[i], 3.6 + best[i + 3]);
		if (s && s.jong === 20 && n1 && ((n1.cho === O && (n1.jung === 0 || n1.jung === 4)) || "다습지고는".includes(chars[i + 1])))
			best[i] = Math.max(best[i], 1 + best[i + 1]);
		if (s && s.jong === 8 && chars[i + 1] && "게까거수".includes(chars[i + 1])) best[i] = Math.max(best[i], 1 + best[i + 1]);
	}
	return best[0];
}

export interface RomajaOptions {
	/** Extra Hangul words (from your vocabulary folder). */
	extraWords?: ReadonlySet<string>;
}

export interface RomajaResult { text: string; skipped: string[]; notes: string[]; }

function convertPart(part: string, spellFinal: boolean, lex: (s: string) => boolean): { best: string; alts: string[] } | null {
	const cands = parseWord(part, spellFinal);
	if (!cands.length) return null;
	const scored = new Map<string, number>();
	for (const c of cands) {
		const word = c.syls.map(compose).join("");
		const score = coverage(word, lex) * 3 - c.pen;
		if (!scored.has(word) || scored.get(word)! < score) scored.set(word, score);
	}
	const sorted = [...scored.entries()].sort((a, b) => b[1] - a[1]);
	return { best: sorted[0][0], alts: sorted.slice(1, 3).filter(([, s]) => s > sorted[0][1] - 0.5).map(([w]) => w) };
}

const ENGLISH_END = /(?:[dbgjzfvrx]|[^ns]s|sh|th|ck|y)$/;
const KOREAN_LOOK = /eo|eu|ae|oe|ui|yeo|ya|yu|wa|wo|kk|tt|pp|jj|ng[aeiou]|-|(?:yo|seyo|haeyo|nida|neun|eul|reul|ida)$/;

export function convertRomaja(text: string, opts: RomajaOptions = {}): RomajaResult {
	const lex = (s: string) => BUILTIN_KOREAN.has(s) || !!opts.extraWords?.has(s);
	const skipped: string[] = [];
	const notes: string[] = [];
	const mr = text.replace(/\b(ch|[ptk])['’](?=[aeiouwyŏŭ])/gi, "$1").replace(/w[ŏǒ]/g, "wo").replace(/[ŏǒ]/g, "eo").replace(/[ŎǑ]/g, "Eo").replace(/[ŭǔ]/g, "eu").replace(/[ŬǓ]/g, "Eu");
	const WORD = /[A-Za-z]+(?:['’\-.][A-Za-z]+)*/g;
	const found = [...mr.matchAll(WORD)].map((m) => {
		const word = m[0];
		const parts = word.toLowerCase().replace(/shi/g, "si").split(/['’\-.]/);
		let res: string | null = "";
		const alts: string[] = [];
		for (let i = 0; i < parts.length; i++) {
			const r = convertPart(parts[i], i < parts.length - 1, lex);
			if (!r) { res = null; break; }
			res += r.best;
			alts.push(...r.alts);
		}
		return { word, index: m.index, res, alts, parts: parts.length };
	});
	// Leave English alone when a selection mixes languages ("I want some" stays as it is)
	const english = leaveAsEnglish(found.map((f, k) => ({
		valid: f.res !== null,
		english: ENGLISH_WORDS.has(f.word.toLowerCase()),
		native: f.res !== null && lex(f.res),
		forceEnglish: f.word === "I",
		// Revised Romanization accepts many English spellings, so an unknown word only
		// counts as Korean when it looks Korean, and as English when it ends in a way
		// RR words never do (tired, cars)
		weight: f.res !== null && (lex(f.res) || KOREAN_LOOK.test(f.word.toLowerCase())) ? 1
			: ENGLISH_END.test(f.word.toLowerCase()) ? -0.5 : 0.3,
		breakBefore: k > 0 && /[.!?\n:]/.test(mr.slice(found[k - 1].index + found[k - 1].word.length, f.index)),
	})));
	let out = "";
	let last = 0;
	found.forEach((f, k) => {
		out += mr.slice(last, f.index);
		last = f.index + f.word.length;
		if (f.res === null || english[k]) {
			skipped.push(f.word);
			out += f.word;
			return;
		}
		if (f.alts.length && f.parts === 1) notes.push(`${f.res} (or ${f.alts.join(", ")})`);
		out += f.res;
	});
	out += mr.slice(last);
	return { text: out, skipped, notes };
}
