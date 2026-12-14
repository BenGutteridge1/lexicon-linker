// Generates common conjugated forms of a Korean verb/adjective (…다), so that
// 먹었어요, 먹습니다, 먹고 … are recognised as 먹다.

import { compose, decompose, Syl } from "./hangul";

const A = 0, EO = 4, O_V = 8, U = 13, EU = 18, I = 20, AE = 1, E = 5, YEO = 6, WA = 9, WO = 14, OE = 11, WAE = 10;
const JONG_B = 17, JONG_N = 4, JONG_L = 8, JONG_SS = 20;
const R_CHO = 5;

const withJong = (s: Syl, jong: number) => compose({ ...s, jong });
const syl = (cho: number, jung: number, jong = 0) => compose({ cho, jung, jong });

function brightVowel(jung: number): boolean {
	return jung === A || jung === O_V || jung === 2 /* ㅑ */ || jung === WA;
}

/** Stem + 아/어 contracted (가 → 가, 보 → 봐, 마시 → 마셔, 하 → 해). Returns the stem with the vowel merged. */
function infinitive(stem: string): string[] {
	const chars = Array.from(stem);
	const last = decompose(chars[chars.length - 1]);
	if (!last) return [];
	const head = chars.slice(0, -1).join("");
	const prev = chars.length > 1 ? decompose(chars[chars.length - 2]) : null;
	if (last.jong !== 0) {
		const out = [stem + (brightVowel(last.jung) ? "아" : "어")];
		// ㅂ-irregular (덥 → 더워, 고맙 → 고마워)
		if (last.jong === JONG_B) out.push(head + syl(last.cho, last.jung) + "워");
		// ㄷ-irregular (듣 → 들어)
		if (last.jong === 7) out.push(head + withJong(last, JONG_L) + "어");
		return out;
	}
	if (stem.endsWith("하")) return [head + "해"];
	switch (last.jung) {
		case A: case EO: case AE: case E: case YEO: return [stem];
		case O_V: return [head + syl(last.cho, WA)];
		case U: return [head + syl(last.cho, WO)];
		case I: return [head + syl(last.cho, YEO)];
		case OE: return [head + syl(last.cho, WAE)];
		case EU: {
			// 르-irregular: 모르 → 몰라, 부르 → 불러
			if (last.cho === R_CHO && prev && prev.jong === 0) {
				const p = compose({ ...prev, jong: JONG_L });
				return [chars.slice(0, -2).join("") + p + syl(R_CHO, brightVowel(prev.jung) ? A : EO)];
			}
			const bright = prev ? brightVowel(prev.jung) : false;
			return [head + syl(last.cho, bright ? A : EO)];
		}
	}
	return [stem + "어"];
}

const PLAIN = ["다", "고", "지", "지만", "는", "는데", "게", "기", "죠", "지요", "네요", "던", "자", "겠다", "겠어요", "겠습니다"];
const AFTER_CONSONANT = ["습니다", "습니까", "으면", "으세요", "으니까", "을", "을까요", "은", "을게요", "으려고", "으셨어요", "읍시다"];
const AFTER_VOWEL = ["세요", "면", "니까", "려고", "셨어요", "십니다"];
const INF_EXT = ["", "요", "서", "도", "야", "주세요"];
const PAST_EXT = ["어요", "어", "다", "습니다", "는데", "지만", "던", "고", "을"];

export function koreanForms(word: string): string[] {
	const w = word.trim();
	const out = new Set<string>([w]);
	if (w.length < 2 || !w.endsWith("다")) return [...out];
	const stem = w.slice(0, -1);
	const chars = Array.from(stem);
	const last = decompose(chars[chars.length - 1]);
	if (!last) return [...out];
	const head = chars.slice(0, -1).join("");
	for (const e of PLAIN) out.add(stem + e);
	if (last.jong !== 0) {
		for (const e of AFTER_CONSONANT) out.add(stem + e);
		if (last.jong === JONG_L) {
			// ㄹ-stems drop ㄹ: 살 → 삽니다, 사세요, 사는
			const bare = head + syl(last.cho, last.jung);
			out.add(bare + "는");
			out.add(head + withJong({ ...last }, JONG_B) + "니다");
			out.add(bare + "세요");
		}
	} else {
		for (const e of AFTER_VOWEL) out.add(stem + e);
		out.add(head + withJong(last, JONG_B) + "니다");
		out.add(head + withJong(last, JONG_B) + "니까");
		out.add(head + withJong(last, JONG_N));
		out.add(head + withJong(last, JONG_L));
		out.add(head + withJong(last, JONG_L) + "게요");
		out.add(head + withJong(last, JONG_L) + "까요");
	}
	for (const inf of infinitive(stem)) {
		for (const e of INF_EXT) out.add(inf + e);
		const ic = Array.from(inf);
		const li = decompose(ic[ic.length - 1]);
		if (!li) continue;
		const ih = ic.slice(0, -1).join("");
		// past: merge ㅆ into the last syllable when it has no final (가 → 갔), else add 었/았
		if (li.jong !== 0) continue;
		const past = ih + withJong(li, JONG_SS);
		for (const e of PAST_EXT) out.add(past + e);
	}
	// noun + 하다: the noun alone is the same word (공부하다 → 공부)
	if (stem.endsWith("하") && stem.length > 1) out.add(head);
	return [...out];
}

/** Endings / particles that may follow a Korean word in a sentence. */
export const KOREAN_PARTICLES = [
	"은", "는", "이", "가", "을", "를", "에", "에서", "에게", "한테", "께", "의", "도", "만", "와", "과", "랑", "이랑",
	"하고", "로", "으로", "부터", "까지", "보다", "처럼", "요", "이요", "이다", "이에요", "예요", "입니다", "이야", "야",
	"에도", "에서도", "에는", "에서는", "은요", "는요", "도요", "만요", "들", "들이", "들은", "들을", "들도", "께서",
	"에게서", "한테서", "마다", "밖에", "조차", "마저", "이나", "나", "이든지", "든지", "같이", "만큼", "대로",
	"으로서", "로서", "으로써", "로써", "이라도", "라도", "이며", "며", "이고", "인데", "이지만", "이었어요", "였어요",
	"이었다", "였다", "이었습니다", "였습니다", "이라서", "라서", "이라고", "라고", "이니까", "니까", "이지", "지",
	"에요", "이랑은",
];
