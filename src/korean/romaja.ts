// Romaja (Revised Romanization) → Hangul.
//
// Romanization follows pronunciation, so one romaja word can match several
// spellings (meogeoyo = 먹어요 or 머거요). We enumerate every Hangul spelling
// whose romanization is exactly the input, then pick the one best covered by
// the lexicon (built-in words + your vocabulary folder).

import {
	Syl, compose, decompose, boundary, VOWEL_R, ONSET_R, FINAL_R, O, I_VOWEL, isDoubleCoda,
} from "./hangul";
import { BUILTIN_KOREAN } from "./lexicon";

interface BoundEntry { jong: number; cho: number; iOnly: boolean | null; }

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
for (let jong = 0; jong < 28; jong++) {
	for (let cho = 0; cho < 19; cho++) {
		const a = boundary(jong, cho, 0);
		const b = boundary(jong, cho, I_VOWEL);
		if (a === b) addBound(a, { jong, cho, iOnly: null });
		else {
			addBound(a, { jong, cho, iOnly: false });
			addBound(b, { jong, cho, iOnly: true });
		}
	}
}

// Informal spellings that keep a silent ㅎ: johayo → 좋아요, silheoyo → 싫어요
addBound("h", { jong: 27, cho: O, iOnly: null });
addBound("nh", { jong: 6, cho: O, iOnly: null });
addBound("lh", { jong: 15, cho: O, iOnly: null });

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
const VOWELS: [string, number][] = VOWEL_R.map((r, jung) => [r, jung] as [string, number]);

function codaPenalty(jong: number): number {
	if (jong === 0) return 0;
	if (isDoubleCoda(jong)) return 1.5;
	if ([2, 22, 23, 24, 25, 26, 27].includes(jong)) return 0.7;
	if (jong === 7) return 0.25;
	if (jong === 19 || jong === 20) return 0.1;
	return 0;
}

interface Partial { jong: number; tail: Syl[]; pen: number; }
const CAP = 150;

function parseWord(r: string, spellFinal: boolean): { syls: Syl[]; pen: number }[] {
	const n = r.length;
	const memo = new Map<number, Partial[]>();

	const vowelsAt = (q: number) => VOWELS.filter(([v]) => r.startsWith(v, q));

	const suffix = (p: number): Partial[] => {
		const hit = memo.get(p);
		if (hit) return hit;
		const out: Partial[] = [];
		const rest = r.slice(p);
		const finals = spellFinal ? SPELL_FINALS[rest] ?? FINALS.get(rest) : FINALS.get(rest);
		if (finals) for (const jong of finals) out.push({ jong, tail: [], pen: codaPenalty(jong) });
		for (let q = p; q <= Math.min(n, p + 4); q++) {
			const entries = BOUND.get(r.slice(p, q));
			if (!entries) continue;
			for (const [vr, jung] of vowelsAt(q)) {
				const isI = jung === I_VOWEL;
				const sub = suffix(q + vr.length);
				if (!sub.length) continue;
				for (const e of entries) {
					if (e.iOnly !== null && e.iOnly !== isI) continue;
					let pen = codaPenalty(e.jong);
					if (q === p) {
						// "eo" is ㅓ, not ㅔ+ㅗ, unless written with a hyphen
						let merged = false;
						for (let k = 1; k <= 3 && k <= p; k++) if (VOWEL_SET.has(r.slice(p - k, p) + vr)) merged = true;
						pen += merged ? 2.5 : e.jong === 0 ? 0.6 : 0;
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
		for (const [vr, jung] of vowelsAt(or.length)) {
			for (const s of suffix(or.length + vr.length)) {
				results.push({ syls: [{ cho, jung, jong: s.jong }, ...s.tail], pen: s.pen + extra });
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
			if (lex(piece)) best[i] = Math.max(best[i], len * (len > 1 ? 1.2 : 1) + best[i + len]);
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

export function convertRomaja(text: string, opts: RomajaOptions = {}): RomajaResult {
	const lex = (s: string) => BUILTIN_KOREAN.has(s) || !!opts.extraWords?.has(s);
	const skipped: string[] = [];
	const notes: string[] = [];
	const out = text.replace(/[A-Za-z]+(?:['’\-.][A-Za-z]+)*/g, (word) => {
		const parts = word.toLowerCase().replace(/shi/g, "si").split(/['’\-.]/);
		let res = "";
		const alts: string[] = [];
		for (let i = 0; i < parts.length; i++) {
			const r = convertPart(parts[i], i < parts.length - 1, lex);
			if (!r) { skipped.push(word); return word; }
			res += r.best;
			alts.push(...r.alts);
		}
		if (alts.length && parts.length === 1) notes.push(`${res} (or ${alts.join(", ")})`);
		return res;
	});
	return { text: out, skipped, notes };
}
