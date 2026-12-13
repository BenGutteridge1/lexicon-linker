// Hangul syllable composition and Revised Romanization (Hangul → Latin).

export const CHO = ["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
export const JUNG = ["ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅘ","ㅙ","ㅚ","ㅛ","ㅜ","ㅝ","ㅞ","ㅟ","ㅠ","ㅡ","ㅢ","ㅣ"];
export const JONG = ["","ㄱ","ㄲ","ㄳ","ㄴ","ㄵ","ㄶ","ㄷ","ㄹ","ㄺ","ㄻ","ㄼ","ㄽ","ㄾ","ㄿ","ㅀ","ㅁ","ㅂ","ㅄ","ㅅ","ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];

export const ONSET_R = ["g","kk","n","d","tt","r","m","b","pp","s","ss","","j","jj","ch","k","t","p","h"];
export const VOWEL_R = ["a","ae","ya","yae","eo","e","yeo","ye","o","wa","wae","oe","yo","u","wo","we","wi","yu","eu","ui","i"];
export const FINAL_R = ["","k","k","k","n","n","n","t","l","k","m","l","l","l","p","l","m","p","p","t","t","ng","t","t","k","t","p","t"];

export interface Syl { cho: number; jung: number; jong: number; }

export const O = 11; // ㅇ onset
export const H = 18; // ㅎ onset
export const I_VOWEL = 20; // ㅣ

export function compose(s: Syl): string {
	return String.fromCharCode(0xac00 + (s.cho * 21 + s.jung) * 28 + s.jong);
}

export function decompose(ch: string): Syl | null {
	const c = ch.charCodeAt(0) - 0xac00;
	if (c < 0 || c > 11171) return null;
	return { cho: Math.floor(c / 588), jung: Math.floor((c % 588) / 28), jong: c % 28 };
}

export const isHangul = (s: string) => /[가-힣]/.test(s);

// jong index → cho index when the coda moves onto a following vowel
const JONG_TO_CHO: Record<number, number> = {
	1: 0, 2: 1, 4: 2, 7: 3, 8: 5, 16: 6, 17: 7, 19: 9, 20: 10, 22: 12, 23: 14, 24: 15, 25: 16, 26: 17,
};
// double codas: [first jong, second cho (-1 = silent ㅎ)]
const DOUBLE: Record<number, [number, number]> = {
	3: [1, 9], 5: [4, 12], 6: [4, -1], 9: [8, 0], 10: [8, 6], 11: [8, 7], 12: [8, 9], 13: [8, 16], 14: [8, 17], 15: [8, -1], 18: [17, 9],
};
export const isDoubleCoda = (j: number) => j in DOUBLE;

type Group = "K" | "T" | "P" | "N" | "L" | "M" | "NG" | "";
export function codaGroup(j: number): Group {
	if (j === 0) return "";
	switch (FINAL_R[j]) {
		case "k": return "K";
		case "t": return "T";
		case "p": return "P";
		case "n": return "N";
		case "l": return "L";
		case "m": return "M";
		case "ng": return "NG";
	}
	return "";
}

/** Romanization of the junction between a coda and the next onset. */
export function boundary(jong: number, cho: number, nextJung: number): string {
	if (jong === 0) return ONSET_R[cho];
	const g = codaGroup(jong);
	if (cho === O) {
		if (jong === 21) return "ng";
		if (jong === 27) return "";
		if (jong === 6) return "n";
		if (jong === 15) return "r";
		if (DOUBLE[jong]) {
			const [first, second] = DOUBLE[jong];
			if (second === 16 && nextJung === I_VOWEL) return FINAL_R[first] + "ch";
			return FINAL_R[first] + ONSET_R[second];
		}
		if (nextJung === I_VOWEL && jong === 7) return "j";
		if (nextJung === I_VOWEL && jong === 25) return "ch";
		return ONSET_R[JONG_TO_CHO[jong]];
	}
	if (cho === H) {
		if (jong === 9) return "lk";
		if (g === "K") return "k";
		if (g === "P") return "p";
		if (jong === 22 || jong === 23) return "ch";
		if (g === "T") return "t";
		return FINAL_R[jong] + "h";
	}
	// ㅎ-final aspirates a following ㄱ ㄷ ㅈ, and ㅎ+ㅅ → ss
	if (jong === 27 || jong === 6 || jong === 15) {
		const pre = jong === 27 ? "" : jong === 6 ? "n" : "l";
		if (cho === 0) return pre + "k";
		if (cho === 3) return pre + "t";
		if (cho === 12) return pre + "ch";
		if (cho === 9) return pre + (jong === 27 ? "ss" : "s");
	}
	if (cho === 2) { // ㄴ
		return { K: "ngn", T: "nn", P: "mn", N: "nn", M: "mn", NG: "ngn", L: "ll", "": "n" }[g];
	}
	if (cho === 6) { // ㅁ
		return { K: "ngm", T: "nm", P: "mm", N: "nm", M: "mm", NG: "ngm", L: "lm", "": "m" }[g];
	}
	if (cho === 5) { // ㄹ
		return { K: "ngn", T: "nn", P: "mn", N: "ll", M: "mn", NG: "ngn", L: "ll", "": "r" }[g];
	}
	return FINAL_R[jong] + ONSET_R[cho];
}

/** Revised Romanization of a Hangul word (no spaces). */
export function romanizeWord(word: string): string {
	const syls: Syl[] = [];
	for (const ch of word) {
		const s = decompose(ch);
		if (!s) return word;
		syls.push(s);
	}
	let out = "";
	syls.forEach((s, i) => {
		if (i === 0) out += ONSET_R[s.cho] === "r" ? "r" : ONSET_R[s.cho];
		out += VOWEL_R[s.jung];
		const next = syls[i + 1];
		out += next ? boundary(s.jong, next.cho, next.jung) : FINAL_R[s.jong];
	});
	return out;
}

/** Romanize any text, keeping non-Hangul characters. */
export function romanize(text: string): string {
	return text.replace(/[가-힣]+/g, (w) => romanizeWord(w));
}
