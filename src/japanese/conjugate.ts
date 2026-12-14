// Generates the inflected forms of a Japanese word written in dictionary form,
// so that 食べた, 食べません, 食べられる … are recognised as 食べる.

import { isKanaChar, katakanaToHiragana } from "./kana";

export type JaWordType = "ichidan" | "godan" | "suru" | "kuru" | "i-adj" | "noun" | "auto";

const GODAN: Record<string, { a: string; i: string; e: string; o: string; te: string; ta: string }> = {
	"う": { a: "わ", i: "い", e: "え", o: "お", te: "って", ta: "った" },
	"く": { a: "か", i: "き", e: "け", o: "こ", te: "いて", ta: "いた" },
	"ぐ": { a: "が", i: "ぎ", e: "げ", o: "ご", te: "いで", ta: "いだ" },
	"す": { a: "さ", i: "し", e: "せ", o: "そ", te: "して", ta: "した" },
	"つ": { a: "た", i: "ち", e: "て", o: "と", te: "って", ta: "った" },
	"ぬ": { a: "な", i: "に", e: "ね", o: "の", te: "んで", ta: "んだ" },
	"ぶ": { a: "ば", i: "び", e: "べ", o: "ぼ", te: "んで", ta: "んだ" },
	"む": { a: "ま", i: "み", e: "め", o: "も", te: "んで", ta: "んだ" },
	"る": { a: "ら", i: "り", e: "れ", o: "ろ", te: "って", ta: "った" },
};

const NEG = ["ない", "なかった", "なくて", "なければ", "なきゃ", "ないで", "なく", "ず", "ずに", "ないです", "なかったです"];
const MASU = ["ます", "ません", "ました", "ませんでした", "ましょう", "ませんか", "たい", "たくない", "たかった", "たくて", "たければ", "ながら", "そう", "すぎる", "すぎた", "なさい"];
const TE_EXT = ["", "いる", "います", "いた", "いました", "いない", "いません", "る", "た", "ない", "ください", "しまう", "しまった", "おく", "みる", "も", "は"];
const TA_EXT = ["", "ら", "り", "ろう"];

function teForms(te: string, ta: string): string[] {
	const out: string[] = [];
	for (const x of TE_EXT) out.push(te + x);
	for (const x of TA_EXT) out.push(ta + x);
	// て→ちゃ / で→じゃ contractions
	const ch = te.endsWith("で") ? te.slice(0, -1) + "じゃ" : te.slice(0, -1) + "ちゃ";
	out.push(ch + "う", ch + "った", ch + "います", ch + "いました");
	// ておく → とく, でおく → どく
	const to = te.endsWith("で") ? te.slice(0, -1) + "ど" : te.slice(0, -1) + "と";
	out.push(to + "く", to + "いた", to + "いて", to + "きます");
	return out;
}

function ichidan(stem: string): string[] {
	const out = [stem + "る"];
	for (const s of [...NEG, ...MASU]) out.push(stem + s);
	for (const t of teForms("て", "た")) out.push(stem + t);
	for (const s of ["れば", "よう", "ろ", "よ", "られる", "られない", "られた", "られます", "られません", "られて",
		"させる", "させない", "させた", "させます", "させて", "させられる", "させられた", "させられない", "させられます",
		"させられて", "れる", "れない", "れます", "れた"]) out.push(stem + s);
	return out;
}

function godan(stem: string, last: string, isIku: boolean): string[] {
	const g = GODAN[last];
	if (!g) return [];
	const out = [stem + last];
	for (const s of NEG) out.push(stem + g.a + s);
	for (const s of MASU) out.push(stem + g.i + s);
	const te = isIku ? "って" : g.te;
	const ta = isIku ? "った" : g.ta;
	for (const t of teForms(te, ta)) out.push(stem + t);
	out.push(stem + g.e + "ば", stem + g.e, stem + g.o + "う");
	for (const s of ["る", "ない", "ます", "ません", "た", "なかった", "て"]) out.push(stem + g.e + s); // potential
	for (const s of ["れる", "れた", "れない", "れます", "れて", "せる", "せた", "せない", "せます", "せて",
		"せられる", "せられた", "せられない", "せられます", "される", "された", "されない", "されます"]) out.push(stem + g.a + s);
	return out;
}

function suru(base: string): string[] {
	const out = [base + "する"];
	if (base) out.push(base);
	for (const s of NEG) out.push(base + "し" + s);
	for (const s of MASU) out.push(base + "し" + s);
	for (const t of teForms("して", "した")) out.push(base + t);
	for (const s of ["すれば", "しよう", "しろ", "せよ", "される", "された", "させる", "させた", "させられる", "できる", "できない", "できます", "できません", "できた"])
		out.push(base + s);
	return out;
}

function kuru(k: string /* "来" or "" */): string[] {
	const ko = k || "こ", ki = k || "き", ku = k || "く";
	const out = [ku + "る"];
	for (const s of NEG) out.push(ko + s);
	for (const s of MASU) out.push(ki + s);
	for (const t of teForms("て", "た")) out.push(ki + t);
	for (const s of ["れば"]) out.push(ku + s);
	for (const s of ["よう", "い", "られる", "られない", "させる", "れる"]) out.push(ko + s);
	return out;
}

function iAdj(stem: string): string[] {
	const out: string[] = [];
	for (const s of ["い", "く", "くて", "くない", "くなかった", "かった", "ければ", "さ", "そう", "すぎる", "すぎた",
		"くなる", "くなった", "かったら", "くありません", "いです", "かったです", "くないです"]) out.push(stem + s);
	return out;
}

const E_I_ROW = /[えけげせぜてでねへべぺめれいきぎしじちぢにひびぴみり]/;

/** Which kinds of word a dictionary form could be. */
export function guessTypes(word: string): JaWordType[] {
	const w = word.trim();
	if (w.length < 2) return ["noun"];
	if (w === "来る" || w === "くる") return ["kuru"];
	if (w.endsWith("する")) return ["suru"];
	const last = katakanaToHiragana(w.slice(-1));
	const prev = w.slice(-2, -1);
	if (last === "い" && !/[い]$/.test(katakanaToHiragana(prev)) || w === "いい") return ["i-adj"];
	if (last === "る") {
		if (isKanaChar(prev)) return E_I_ROW.test(katakanaToHiragana(prev)) ? ["ichidan"] : ["godan"];
		return ["ichidan", "godan"]; // 見る / 帰る look the same
	}
	if (GODAN[last] && !isKanaChar(prev) || GODAN[last] && /[ぁ-ゟ]/.test(prev)) {
		if (/^[゠-ヿ]+$/.test(w)) return ["noun"];
		return ["godan"];
	}
	return ["noun"];
}

/** All inflected forms of `word` (including itself). */
export function japaneseForms(word: string, type: JaWordType = "auto"): string[] {
	const w = word.trim();
	const types = type === "auto" ? guessTypes(w) : [type];
	const out = new Set<string>([w]);
	for (const t of types) {
		let forms: string[] = [];
		switch (t) {
			case "ichidan": forms = ichidan(w.slice(0, -1)); break;
			case "godan": forms = godan(w.slice(0, -1), katakanaToHiragana(w.slice(-1)), /^(行|い|往|逝)く$/.test(w)); break;
			case "suru": forms = suru(w.slice(0, -2)); break;
			case "kuru": forms = kuru(w.startsWith("来") ? "来" : ""); break;
			case "i-adj":
				forms = w === "いい" ? iAdj("よ").concat(["いい", "いいです"]) : iAdj(w.slice(0, -1));
				if (w === "良い") forms.push(...iAdj("良"));
				break;
		}
		for (const f of forms) if (f.length) out.add(f);
	}
	return [...out];
}

/** The part of the word that stays the same when it inflects (食べる → 食べ). */
export function japaneseStem(word: string): string {
	const types = guessTypes(word);
	if (types.includes("suru")) return word.slice(0, -2);
	if (types.includes("noun")) return word;
	return word.slice(0, -1);
}
