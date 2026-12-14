import {
	SYLLABLES, KATAKANA_OVERRIDES, isVowel, hiraganaToKatakana, katakanaLongVowels,
} from "./kana";
import { BUILTIN_LOANWORDS } from "./loanwords";
import { ENGLISH_WORDS, GuardWord, leaveAsEnglish } from "../english";

export type KanaTarget = "hiragana" | "katakana" | "auto";

export interface RomajiOptions {
	target: KanaTarget;
	/** . , ? ! → 。、？！ etc. */
	punctuation: boolean;
	/** Remove spaces between converted words. */
	removeSpaces: boolean;
	/** Katakana: write repeated vowels as ー (koohii → コーヒー). */
	katakanaLongVowelMark: boolean;
	/** Extra words (katakana) that auto mode should write in katakana. */
	extraKatakana?: ReadonlySet<string>;
	/** Words (katakana form) the user wants kept in hiragana in auto mode. */
	forceHiragana?: ReadonlySet<string>;
}

export interface ConversionResult {
	text: string;
	/** Words that were not valid romaji and were left unchanged. */
	skipped: string[];
	/** Words written in katakana (katakana form), for learning. */
	katakanaWords: string[];
	/** Words written in hiragana (katakana form), for learning. */
	hiraganaWords: string[];
	/** Choices that could not be made with certainty, for the user to check. */
	notes: string[];
}

const MACRON: Record<string, string> = {
	"ā": "a", "ī": "i", "ū": "u", "ē": "e", "ō": "o",
	"â": "a", "î": "i", "û": "u", "ê": "e", "ô": "o",
};

// Words whose long ō is おお (not おう) and long ē is ええ (not えい).
// Matched against the macron-free spelling with "oo"/"ee".
const OO_WORDS = [
	"ookii", "ookiku", "ookikute", "ookikatta", "ookina", "ooki", "ooi", "ooku", "ookute", "ookatta",
	"tooi", "tooku", "tookute", "tookatta", "tooru", "toori", "toosu", "tooshi", "too", "tooka",
	"koori", "kooru", "ookami", "hoo", "ooyake", "ikidooru", "moyoosu", "moyooshi", "oou", "oozei",
	"oosaka", "koorogi", "todokooru", "hoozuki", "hoobaru", "oomisoka", "oozora", "ooame", "ooyuki",
	"oogoe", "ooya", "oomori", "oomugi", "ooini", "oosama",
];
const EE_WORDS = ["ee", "nee", "oneesan", "oneechan", "eeto", "heee", "hee"];

// Common words usually typed without the apostrophe that separates ん from a
// following vowel or y (kin'youbi). Plain Hepburn would read them as にゃ/ね etc.
const N_APOSTROPHE: Record<string, string> = {
	kinyoubi: "kin'youbi", kinyou: "kin'you", honya: "hon'ya", honyasan: "hon'yasan", konya: "kon'ya",
	genin: "gen'in", senen: "sen'en", manin: "man'in", tenin: "ten'in", shinya: "shin'ya",
	shinyuu: "shin'yuu", hanei: "han'ei", renai: "ren'ai",
	kenichi: "ken'ichi", junichi: "jun'ichi", shunichi: "shun'ichi", junichirou: "jun'ichirou",
};

const HONORIFIC_SUFFIXES = new Set([
	"san", "sama", "chan", "kun", "sensei", "senpai", "sempai", "dono", "tachi", "shi", "senshu",
]);
const SENTENCE_FINAL = new Set(["yo", "ne", "nee", "yone", "na", "naa", "zo", "ze", "sa"]);

// Fixed expressions where は/へ is spelled with "wa"/"e" inside one word.
const FIXED: Record<string, string> = {
	konnichiwa: "こんにちは", konbanwa: "こんばんは", kombanwa: "こんばんは",
	dewa: "では", dewanai: "ではない", dewanaku: "ではなく", dewanakute: "ではなくて",
	dewanakatta: "ではなかった", dewaarimasen: "ではありません", dewaarimasendeshita: "ではありませんでした",
	tewa: "ては", towa: "とは", karawa: "からは", madewa: "までは", yoriwa: "よりは", dakewa: "だけは",
	ewa: "へは", nowa: "のは",
};

// Common words people sometimes write with the particle joined: watashiwa → わたしは.
const JOINABLE = new Set([
	"watashi", "watakushi", "atashi", "boku", "ore", "anata", "kimi", "kare", "kanojo",
	"karera", "watashitachi", "bokutachi", "kore", "sore", "are", "kochira", "sochira", "achira",
	"koko", "soko", "asoko", "kyou", "ashita", "kinou", "ima", "nihon", "nihongo", "eigo",
	"sensei", "gakusei", "tomodachi", "namae", "shigoto", "kazoku", "kono", "sono", "ano",
]);

const PREDICATE_END = /(da|ta|masu|desu|nai|mashita|deshita|masen|u|ii|ai|oi|ui|ku|ru|tsu|mu|bu|nu|gu|su)$/;

// Hepburn writes both ず/づ as "zu" and じ/ぢ as "ji". These words take づ/ぢ.
const DZ_RULES: [RegExp, string, string][] = [
	[/tsuzu/g, "tsudu", ""], [/chiji(m|r|k)/g, "chidi$1", ""], [/^hanaji/, "hanadi", ""],
	[/^mikazuki/, "mikaduki", ""], [/^kozutsumi/, "kodutsumi", ""], [/^tezuku/, "teduku", ""],
	[/^kanazukai/, "kanadukai", ""], [/^chikazu(k|i)/, "chikadu$1", ""], [/^kotozuke/, "kotoduke", ""],
	[/^kizuk/, "kiduk", "きづく (気づく) or きずく (築く)?"], [/^okozukai/, "okodukai", ""],
	[/^tsunezune/, "tsunedune", ""], [/^hitozuma/, "hitoduma", ""], [/^ichizuke/, "ichiduke", ""],
];



interface Token { kind: "word" | "other"; text: string; }

const LETTER = "A-Za-zĀāĪīŪūĒēŌōÂâÎîÛûÊêÔô";
const WORD_RE = new RegExp(`[${LETTER}]+(?:['’\\-][${LETTER}]*)*`, "g");

function tokenize(text: string): Token[] {
	const tokens: Token[] = [];
	let last = 0;
	for (const m of text.matchAll(WORD_RE)) {
		const i = m.index;
		if (i > last) tokens.push({ kind: "other", text: text.slice(last, i) });
		tokens.push({ kind: "word", text: m[0] });
		last = i + m[0].length;
	}
	if (last < text.length) tokens.push({ kind: "other", text: text.slice(last) });
	return tokens;
}

/** Replace macrons for a hiragana target, honouring おお / ええ words. */
function expandMacronsHiragana(w: string): string {
	if (!/[āīūēōâîûêô]/.test(w)) return w;
	const asOo = w.replace(/[ōô]/g, "oo").replace(/[ēê]/g, "ee");
	const hasOoWord = OO_WORDS.some((p) => asOo === p || asOo.startsWith(p) && p.length >= 4);
	const hasEeWord = EE_WORDS.includes(asOo);
	let out = "";
	for (const ch of w) {
		const base = MACRON[ch];
		if (!base) { out += ch; continue; }
		if (base === "o") out += hasOoWord ? "oo" : "ou";
		else if (base === "e") out += hasEeWord ? "ee" : "ei";
		else out += base + base;
	}
	return out;
}

/** Macrons → hyphen for katakana (kōhī → ko-hi-). */
function expandMacronsKatakana(w: string): string {
	let out = "";
	for (const ch of w) {
		const base = MACRON[ch];
		out += base ? base + "-" : ch;
	}
	return out;
}

/**
 * Convert one romaji word (lower case, no spaces) to hiragana.
 * Returns null if any part is not valid romaji.
 * In katakana mode, a few spellings (ti, di, tu, du, wo) follow loanword use.
 */
const L_CHUNK = /^l(?:ya|yu|yo|tsu|tu|wa|ka|ke|a|i|u|e|o)/;
function smallLAllowed(w: string, i: number): boolean {
	const m = L_CHUNK.exec(w.slice(i));
	if (!m) return false;
	const chunk = m[0];
	if (i === 0) return chunk.length === w.length;
	const before = w.slice(0, i);
	if (/^l(?:tsu|tu)$/.test(chunk)) return /[aiueo]$/.test(before);
	if (/^ly/.test(chunk)) return /[^aeou]i$/.test(before);
	if (chunk === "lwa") return /[kg]u$/.test(before);
	if (/^l[ka]/.test(chunk) && chunk.length === 3) return /[aiueo]$/.test(before);
	if (/^l[aieo]$/.test(chunk) && /(?:fu|vu|tsu|ku|gu)$/.test(before)) return true;
	if (/^l[iu]$/.test(chunk) && /[td]e$/.test(before)) return true;
	if (chunk === "le" && /(?:shi|chi|ji)$/.test(before)) return true;
	return false;
}

export function wordToKana(word: string, katakanaMode: boolean): string | null {
	const w = word.toLowerCase().replace(/’/g, "'");
	let out = "";
	let i = 0;
	const n = w.length;
	while (i < n) {
		const c = w[i];
		const next = w[i + 1];
		if (c === "'") {
			// syllable separator after n (shin'ya) – drop it
			if (w[i - 1] === "n") { i++; continue; }
			return null;
		}
		if (c === "-") {
			if (i > 0 && (isVowel(w[i - 1]) || w[i - 1] === "-")) { out += "ー"; i++; continue; }
			if (w[i - 1] === "n") { i++; continue; } // shin-ichi
			return null;
		}
		if (c === "n") {
			if (next === undefined || next === "'" || next === "-") { out += "ん"; i++; continue; }
			if (next === "n") {
				const after = w[i + 2];
				if (isVowel(after) || after === "y") { out += "ん"; i++; continue; } // konnichi
				out += "ん"; i += 2; continue; // IME style "nn"
			}
			if (!isVowel(next) && next !== "y") { out += "ん"; i++; continue; }
		}
		if (c === "m" && (next === "b" || next === "p" || (next === "m" && isVowel(w[i + 2])))) {
			out += "ん"; i++; continue; // shimbun, sempai
		}
		// Sokuon: doubled consonant, or t before ch
		if (next && c === next && !isVowel(c) && c !== "n" && c !== "l" && c !== "x" && /[a-z]/.test(c)) {
			out += "っ"; i++; continue;
		}
		if (c === "t" && next === "c" && w[i + 2] === "h") { out += "っ"; i++; continue; }
		// IME small kana with l: only where an IME user would type them (kilya, fula, teli,
		// shile), or a small kana on its own (la, ltsu). Otherwise "like" would be ぃけ.
		if (c === "l" && !smallLAllowed(w, i)) return null;
		let matched = false;
		for (let len = 4; len >= 1; len--) {
			const chunk = w.substring(i, i + len);
			if (chunk.length < len) continue;
			const kana = (katakanaMode && KATAKANA_OVERRIDES[chunk]) || SYLLABLES[chunk];
			if (kana) {
				out += kana;
				i += len;
				matched = true;
				break;
			}
		}
		if (!matched) return null;
	}
	return out;
}

/** Split honorific prefixes/suffixes joined with hyphens (o-cha, Tanaka-san). */
function splitHonorifics(w: string): string[] {
	const parts = w.split("-");
	if (parts.length < 2) return [w];
	const lower = parts.map((p) => p.toLowerCase());
	const out: string[] = [];
	let cur = parts[0];
	for (let k = 1; k < parts.length; k++) {
		const prev = lower[k - 1];
		const isPrefix = k === 1 && (prev === "o" || prev === "go");
		const isSuffix = HONORIFIC_SUFFIXES.has(lower[k]);
		if ((isPrefix || isSuffix) && parts[k].length) {
			out.push(cur);
			cur = parts[k];
		} else {
			cur += "-" + parts[k];
		}
	}
	out.push(cur);
	return out;
}

interface WordCtx {
	prev?: string;          // previous word in the same sentence (lower case)
	next?: string;          // next word in the same sentence (lower case)
	after: string;          // first non-space char after the word ("" = end of text, "\n" = newline)
}

/** Decide how a standalone particle-like word is written. Returns kana or null if not a particle. */
function particle(w: string, ctx: WordCtx): string | null {
	switch (w) {
		case "wa": {
			if (ctx.after === "?" || ctx.after === "？") return "は";
			if (!ctx.prev) return ctx.after === "!" || ctx.after === "！" ? "わ" : "は";
			const final = /^[.!。！]$/.test(ctx.after) || (ctx.next !== undefined && SENTENCE_FINAL.has(ctx.next));
			if (final && PREDICATE_END.test(ctx.prev) && !JOINABLE.has(ctx.prev)) return "わ";
			return "は";
		}
		case "ha": return "は";
		case "wo": return "を";
		case "e":
			if (!ctx.prev) return "え";
			return "へ";
		case "he": return "へ";
		case "o":
			if (!ctx.prev) return "お";
			return "を";
		case "niwa": {
			// 庭 (garden) vs に + は
			const nounBefore = ctx.prev !== undefined && /^(no|kono|sono|ano|ii|hiroi|semai|kirei|chiisai|ookii)$/.test(ctx.prev);
			const particleAfter = ctx.next !== undefined && /^(ga|wo|o|ni|de|no|wa|mo|e|to|kara|made)$/.test(ctx.next);
			return nounBefore || particleAfter ? "にわ" : "には";
		}
	}
	return null;
}

function convertWord(raw: string, ctx: WordCtx, katakana: boolean, opts: RomajiOptions, notes: string[]): string | null {
	const lower = raw.toLowerCase();
	if (katakana && ctx.prev !== undefined) {
		// a whole sentence in katakana still writes particles as ハ/ヲ/ヘ
		const p = lower === "wa" || lower === "ha" ? "ハ" : lower === "wo" || lower === "o" ? "ヲ" : lower === "e" || lower === "he" ? "ヘ" : null;
		if (p && !(lower === "wa" && particle(lower, ctx) === "わ")) return p;
	}
	if (!katakana) {
		const p = particle(lower, ctx);
		if (p) {
			if (lower === "wa" && p === "わ") notes.push("wa → わ (sentence-final)");
			return p;
		}
		const plain = lower.replace(/['’]/g, "");
		if (FIXED[plain]) return FIXED[plain];
		// joined particle: watashiwa, koreo
		for (const base of JOINABLE) {
			if (lower.startsWith(base) && lower.length > base.length) {
				const rest = lower.slice(base.length);
				const tail = rest === "wa" ? "は" : rest === "wo" || rest === "o" ? "を" : null;
				if (tail) {
					const head = wordToKana(base, false);
					if (head) return head + tail;
				}
			}
		}
	}
	const nWord = N_APOSTROPHE[raw.toLowerCase()];
	const parts = splitHonorifics(nWord ?? raw);
	let out = "";
	for (const part of parts) {
		let pre = katakana ? expandMacronsKatakana(part) : expandMacronsHiragana(part).toLowerCase();
		if (!katakana) {
			for (const [re, rep, note] of DZ_RULES) {
				if (re.test(pre)) {
					re.lastIndex = 0;
					pre = pre.replace(re, rep);
					if (note) notes.push(note);
				}
				re.lastIndex = 0;
			}
		}
		const kana = wordToKana(pre, katakana);
		if (kana === null) return null;
		out += kana;
	}
	if (katakana) {
		out = hiraganaToKatakana(out);
		if (opts.katakanaLongVowelMark) out = katakanaLongVowels(out);
	}
	return out;
}

// Spellings that only occur in loanwords.
const FOREIGN_PATTERN = /(f[aieo]|v[aiueo]|she|je|che|ts[aieo]|thi|dhi|twu|dwu|w[ie]|kw[aieo]|gwa|ye|dyu|[aiueo]-)/;

/** Katakana form of a word for dictionary lookups (long vowels normalised to ー). */
export function katakanaKey(word: string): string | null {
	const kana = wordToKana(expandMacronsKatakana(word.toLowerCase()), true);
	if (kana === null) return null;
	return katakanaLongVowels(hiraganaToKatakana(kana));
}

function variants(key: string): string[] {
	return [key, key.replace(/オウ/g, "オー").replace(/エイ/g, "エー")];
}

/** Auto mode: should this word be katakana? */
export function looksKatakana(raw: string, opts: RomajiOptions): boolean {
	const letters = raw.replace(/[^A-Za-zĀ-ž]/g, "");
	const key = katakanaKey(raw);
	if (key && opts.forceHiragana && variants(key).some((v) => opts.forceHiragana!.has(v))) return false;
	if (letters.length >= 2 && letters === letters.toUpperCase()) return true;
	if (!key) return false;
	for (const v of variants(key)) {
		if (BUILTIN_LOANWORDS.has(v) || opts.extraKatakana?.has(v)) return true;
	}
	const w = raw.toLowerCase().replace(/[āīūēōâîûêô]/g, (m) => MACRON[m] + MACRON[m]);
	// "di" is ディ in loanwords (disuku), but ぢ in a few native words (chidimu, hanadi)
	if (w.includes("di") && !/(chi|ti|na)di/.test(w)) return true;
	return FOREIGN_PATTERN.test(w);
}

const PUNCT: Record<string, string> = {
	".": "。", ",": "、", "?": "？", "!": "！", "~": "〜", ":": "：", ";": "；",
	"(": "（", ")": "）", "]": "」",
};

/** Convert romaji text (which may contain markdown and non-romaji words) to kana. */
// Common Japanese words that are also English words; they count as Japanese when the
// context is unclear (eki made, kite kudasai, kore to sore).
const JA_COMMON = new Set(`
a i e o wa ga no ni de to mo ka ne yo na da he wo ya made kara are sore kore ore kite tame dame take sake mine
home name same hate mate do go so me hi ii ie ue man pan ten hen son ban kin bin fun nan hon ken sen
mama papa
`.split(/\s+/).filter(Boolean));

function isJapaneseWord(lower: string, opts: RomajiOptions): boolean {
	if (JA_COMMON.has(lower)) return true;
	const key = katakanaKey(lower);
	if (!key) return false;
	return variants(key).some((v) => BUILTIN_LOANWORDS.has(v) || !!opts.extraKatakana?.has(v));
}

export function convertRomaji(text: string, opts: RomajiOptions): ConversionResult {
	const tokens = tokenize(text);
	const skipped: string[] = [];
	const katakanaWords: string[] = [];
	const hiraganaWords: string[] = [];
	const notes: string[] = [];
	const wordIdx = tokens.map((t, i) => (t.kind === "word" ? i : -1)).filter((i) => i >= 0);
	const converted: (string | null)[] = tokens.map(() => null);

	const sentenceBreak = (s: string) => /[.!?。！？\n]/.test(s);

	// Leave English alone when a selection mixes languages ("I want some" stays as it is)
	const guard: GuardWord[] = wordIdx.map((ti, k) => {
		const raw = tokens[ti].text;
		const lower = raw.toLowerCase();
		const between = k > 0 ? tokens.slice(wordIdx[k - 1] + 1, ti).map((t) => t.text).join("") : "";
		return {
			valid: convertWord(raw, { after: "" }, opts.target === "katakana", opts, []) !== null,
			english: ENGLISH_WORDS.has(lower),
			native: isJapaneseWord(lower, opts),
			forceEnglish: raw === "I",
			breakBefore: /[.!?。！？\n:：]/.test(between),
		};
	});
	const english = leaveAsEnglish(guard);

	for (let k = 0; k < wordIdx.length; k++) {
		const ti = wordIdx[k];
		const raw = tokens[ti].text;
		// context
		let prev: string | undefined;
		if (k > 0) {
			const between = tokens.slice(wordIdx[k - 1] + 1, ti).map((t) => t.text).join("");
			if (!sentenceBreak(between)) prev = tokens[wordIdx[k - 1]].text.toLowerCase();
		}
		let next: string | undefined;
		const afterText = tokens.slice(ti + 1).map((t) => t.text).join("");
		const afterTrim = afterText.replace(/^[ \t*_=~`]+/, "");
		const after = afterTrim.length ? afterTrim[0] : "";
		if (k + 1 < wordIdx.length) {
			const between = tokens.slice(ti + 1, wordIdx[k + 1]).map((t) => t.text).join("");
			if (!sentenceBreak(between)) next = tokens[wordIdx[k + 1]].text.toLowerCase();
		}
		const ctx: WordCtx = { prev, next, after };
		if (english[k]) {
			skipped.push(raw);
			continue;
		}

		let katakana = opts.target === "katakana";
		if (opts.target === "auto") katakana = looksKatakana(raw, opts);
		const out = convertWord(raw, ctx, katakana, opts, notes);
		if (out === null) {
			skipped.push(raw);
			continue;
		}
		converted[ti] = out;
		const key = katakanaKey(raw);
		if (key) (katakana ? katakanaWords : hiraganaWords).push(key);
	}

	// Rebuild, handling spaces and punctuation between converted words.
	const isConv = (i: number) => converted[i] !== null;
	const nearestWord = (from: number, dir: 1 | -1): number => {
		for (let i = from; i >= 0 && i < tokens.length; i += dir) {
			if (tokens[i].kind === "word") return i;
			if (tokens[i].text.includes("\n")) return -1;
		}
		return -1;
	};
	let out = "";
	for (let i = 0; i < tokens.length; i++) {
		const t = tokens[i];
		if (t.kind === "word") {
			out += converted[i] ?? t.text;
			continue;
		}
		const left = nearestWord(i - 1, -1);
		const right = nearestWord(i + 1, 1);
		const leftConv = left >= 0 && isConv(left);
		const rightConv = right >= 0 && isConv(right);
		let s = t.text;
		if (opts.punctuation && leftConv) {
			// punctuation directly following a converted word
			s = s.replace(/^([ \t*_=~`]*)([.,?!~:;)\]]+)/, (_m, lead: string, p: string) =>
				lead + Array.from(p).map((c) => PUNCT[c] ?? c).join(""));
			s = s.replace(/^([ \t*_=~`]*)"/, "$1」");
		}
		if (opts.punctuation && rightConv) {
			s = s.replace(/"([ \t*_=~`]*)$/, "「$1").replace(/\(([ \t*_=~`]*)$/, "（$1").replace(/\[([ \t*_=~`]*)$/, "「$1");
		}
		if (opts.removeSpaces && leftConv && rightConv && !s.includes("\n")) {
			s = s.replace(/[ \t]+/g, "");
		} else if (opts.removeSpaces && leftConv && !s.includes("\n")) {
			// "desu. Sore" → "です。それ": drop spaces after converted Japanese punctuation
			s = s.replace(/([。、？！])[ \t]+/g, "$1");
		}
		out += s;
	}
	return { text: out, skipped, katakanaWords, hiraganaWords, notes };
}
