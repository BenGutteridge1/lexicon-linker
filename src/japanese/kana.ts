// Romaji syllable table and kana helpers.
// Covers modified Hepburn, Kunrei-shiki, Nihon-shiki and common IME (wapuro) spellings.

export const SYLLABLES: Record<string, string> = {
	a: "あ", i: "い", u: "う", e: "え", o: "お",
	ka: "か", ki: "き", ku: "く", ke: "け", ko: "こ",
	kya: "きゃ", kyu: "きゅ", kye: "きぇ", kyo: "きょ",
	kwa: "くぁ", kwi: "くぃ", kwe: "くぇ", kwo: "くぉ",
	ga: "が", gi: "ぎ", gu: "ぐ", ge: "げ", go: "ご",
	gya: "ぎゃ", gyu: "ぎゅ", gye: "ぎぇ", gyo: "ぎょ", gwa: "ぐぁ",
	sa: "さ", shi: "し", si: "し", su: "す", se: "せ", so: "そ",
	sha: "しゃ", shu: "しゅ", she: "しぇ", sho: "しょ",
	sya: "しゃ", syu: "しゅ", sye: "しぇ", syo: "しょ",
	za: "ざ", ji: "じ", zi: "じ", zu: "ず", ze: "ぜ", zo: "ぞ",
	ja: "じゃ", ju: "じゅ", je: "じぇ", jo: "じょ",
	jya: "じゃ", jyu: "じゅ", jye: "じぇ", jyo: "じょ",
	zya: "じゃ", zyu: "じゅ", zye: "じぇ", zyo: "じょ",
	ta: "た", chi: "ち", ti: "ち", tsu: "つ", tu: "つ", te: "て", to: "と",
	cha: "ちゃ", chu: "ちゅ", che: "ちぇ", cho: "ちょ",
	tya: "ちゃ", tyu: "ちゅ", tye: "ちぇ", tyo: "ちょ",
	cya: "ちゃ", cyu: "ちゅ", cye: "ちぇ", cyo: "ちょ",
	tsa: "つぁ", tsi: "つぃ", tse: "つぇ", tso: "つぉ",
	thi: "てぃ", thu: "てゅ", twu: "とぅ",
	da: "だ", di: "ぢ", du: "づ", dzu: "づ", de: "で", do: "ど",
	dya: "ぢゃ", dyu: "ぢゅ", dyo: "ぢょ",
	dhi: "でぃ", dhu: "でゅ", dwu: "どぅ",
	na: "な", ni: "に", nu: "ぬ", ne: "ね", no: "の",
	nya: "にゃ", nyu: "にゅ", nye: "にぇ", nyo: "にょ",
	ha: "は", hi: "ひ", fu: "ふ", hu: "ふ", he: "へ", ho: "ほ",
	hya: "ひゃ", hyu: "ひゅ", hye: "ひぇ", hyo: "ひょ",
	fa: "ふぁ", fi: "ふぃ", fe: "ふぇ", fo: "ふぉ", fyu: "ふゅ",
	ba: "ば", bi: "び", bu: "ぶ", be: "べ", bo: "ぼ",
	bya: "びゃ", byu: "びゅ", bye: "びぇ", byo: "びょ",
	pa: "ぱ", pi: "ぴ", pu: "ぷ", pe: "ぺ", po: "ぽ",
	pya: "ぴゃ", pyu: "ぴゅ", pye: "ぴぇ", pyo: "ぴょ",
	ma: "ま", mi: "み", mu: "む", me: "め", mo: "も",
	mya: "みゃ", myu: "みゅ", mye: "みぇ", myo: "みょ",
	ya: "や", yu: "ゆ", ye: "いぇ", yo: "よ",
	ra: "ら", ri: "り", ru: "る", re: "れ", ro: "ろ",
	rya: "りゃ", ryu: "りゅ", rye: "りぇ", ryo: "りょ",
	wa: "わ", wi: "うぃ", we: "うぇ", wo: "を",
	va: "ゔぁ", vi: "ゔぃ", vu: "ゔ", ve: "ゔぇ", vo: "ゔぉ",
	vya: "ゔゃ", vyu: "ゔゅ", vyo: "ゔょ",
	// IME-style small kana
	xa: "ぁ", xi: "ぃ", xu: "ぅ", xe: "ぇ", xo: "ぉ",
	xya: "ゃ", xyu: "ゅ", xyo: "ょ",
	xtu: "っ", xtsu: "っ", xwa: "ゎ",
	xka: "ゕ", xke: "ゖ",
	// the same with l (both are standard IME spellings)
	la: "ぁ", li: "ぃ", lu: "ぅ", le: "ぇ", lo: "ぉ",
	lya: "ゃ", lyu: "ゅ", lyo: "ょ",
	ltu: "っ", ltsu: "っ", lwa: "ゎ",
	lka: "ゕ", lke: "ゖ",
};

// Spellings that mean something different when writing loanwords in katakana.
export const KATAKANA_OVERRIDES: Record<string, string> = {
	ti: "てぃ", di: "でぃ", tu: "とぅ", du: "どぅ", wo: "うぉ", dyu: "でゅ",
};

export const VOWELS = "aiueo";

export function isVowel(c: string | undefined): boolean {
	return !!c && VOWELS.includes(c);
}

export function hiraganaToKatakana(s: string): string {
	let out = "";
	for (const ch of s) {
		const cp = ch.codePointAt(0)!;
		out += cp >= 0x3041 && cp <= 0x3096 ? String.fromCodePoint(cp + 0x60) : ch;
	}
	return out;
}

export function katakanaToHiragana(s: string): string {
	let out = "";
	for (const ch of s) {
		const cp = ch.codePointAt(0)!;
		out += cp >= 0x30a1 && cp <= 0x30f6 ? String.fromCodePoint(cp - 0x60) : ch;
	}
	return out;
}

const VOWEL_OF: Record<string, string> = {};
(() => {
	const rows: Record<string, string> = {
		a: "あかさたなはまやらわがざだばぱぁゃゎ",
		i: "いきしちにひみりぎじぢびぴぃ",
		u: "うくすつぬふむゆるぐずづぶぷぅゅゔ",
		e: "えけせてねへめれげぜでべぺぇ",
		o: "おこそとのほもよろをごぞどぼぽぉょ",
	};
	for (const v of Object.keys(rows)) for (const k of rows[v]) VOWEL_OF[k] = v;
})();

/** Vowel sound a (hiragana) kana ends in, if any. */
export function vowelOfKana(k: string): string | undefined {
	return VOWEL_OF[katakanaToHiragana(k)];
}

const VOWEL_KANA: Record<string, string> = { "あ": "a", "い": "i", "う": "u", "え": "e", "お": "o" };

/** Katakana long-vowel style: コオヒイ → コーヒー (only same-vowel repeats). */
export function katakanaLongVowels(kata: string): string {
	const chars = Array.from(kata);
	let out = "";
	for (let i = 0; i < chars.length; i++) {
		const ch = chars[i];
		const hira = katakanaToHiragana(ch);
		const prev = out.length ? Array.from(out).pop()! : "";
		const v = VOWEL_KANA[hira];
		// not when a small vowel follows: スウェ (suwe) is a different sound to スー
		const nextSmall = i + 1 < chars.length && /[ァィゥェォャュョヮぁぃぅぇぉゃゅょゎ]/.test(chars[i + 1]);
		if (v && prev && prev !== "ー" && !nextSmall && vowelOfKana(prev) === v) {
			out += "ー";
			continue;
		}
		out += ch;
	}
	return out;
}

export const isHiragana = (s: string) => /^[ぁ-ゟ]+$/.test(s);
export const isKatakana = (s: string) => /^[゠-ヿ]+$/.test(s);
export const hasKanji = (s: string) => /[一-鿿㐀-䶿々]/.test(s);
export const isKanaChar = (c: string) => /[ぁ-ヿ]/.test(c);
