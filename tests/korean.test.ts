import { test } from "node:test";
import assert from "node:assert/strict";
import { romanizeWord } from "../src/korean/hangul";
import { convertRomaja } from "../src/korean/romaja";

test("hangul → RR", () => {
	const cases: [string, string][] = [
		["한국어", "hangugeo"], ["안녕하세요", "annyeonghaseyo"], ["감사합니다", "gamsahamnida"],
		["먹어요", "meogeoyo"], ["있어요", "isseoyo"], ["없어요", "eopseoyo"], ["좋아요", "joayo"],
		["많다", "manta"], ["신라", "silla"], ["종로", "jongno"], ["축하", "chuka"], ["같이", "gachi"],
		["굳이", "guji"], ["서울", "seoul"], ["학교", "hakgyo"], ["백마", "baengma"], ["설날", "seollal"],
		["결혼", "gyeolhon"], ["읽다", "ikda"], ["닭이", "dalgi"], ["입학", "ipak"],
	];
	const bad = cases.filter(([h, r]) => romanizeWord(h) !== r).map(([h, r]) => `${h} → ${romanizeWord(h)} (want ${r})`);
	assert.deepEqual(bad, []);
});

test("RR → hangul", () => {
	const cases: [string, string][] = [
		["annyeonghaseyo", "안녕하세요"], ["gamsahamnida", "감사합니다"], ["hangugeo", "한국어"],
		["meogeoyo", "먹어요"], ["isseoyo", "있어요"], ["eopseoyo", "없어요"], ["joayo", "좋아요"],
		["saranghae", "사랑해"], ["seoul", "서울"], ["chingu", "친구"], ["haksaeng", "학생"],
		["jeoneun haksaengieyo", "저는 학생이에요"], ["mashisseoyo", "맛있어요"], ["gwaenchanayo", "괜찮아요"],
		["salang", "사랑"], ["iss-eoyo", "있어요"], ["meok-eoyo", "먹어요"], ["mulgogi", "물고기"],
		["wae", "왜"], ["nae", "내"], ["jjigae", "찌개"], ["yeoboseyo", "여보세요"], ["pyeonji", "편지"],
		["kkeut", "끝"], ["oegugin", "외국인"], ["hui", "희"], ["ga-eul", "가을"],
		["bab", "밥"], ["os", "옷"], ["kkoch", "꽃"], ["hapnida", "합니다"], ["hangukeo", "한국어"],
		["hakkyo", "학교"], ["jal meokgesseumnida", "잘 먹겠습니다"], ["hakseng", "학생"], ["pyonji", "편지"],
		["eottoke", "어떻게"], ["p'yŏnji", "편지"], ["t'aekwŏndo", "태권도"], ["hangŭl", "한글"],
		["bap meogeosseoyo", "밥 먹었어요"],
		["bogo sipeoyo", "보고 싶어요"], ["hanguk saram", "한국 사람"], ["mollayo", "몰라요"],
		["gongbuhaeyo", "공부해요"], ["baewoyo", "배워요"], ["eodieyo?", "어디에요?"],
		["kimchi", "김치"], ["kamsahamnida", "감사합니다"], ["naneun", "나는"], ["uri", "우리"], ["eotteoke", "어떻게"],
		["mwo haeyo?", "뭐 해요?"], ["chingureul mannasseoyo", "친구를 만났어요"], ["neomu johayo", "너무 좋아요"],
		["hangeul", "한글"], ["yeongeo", "영어"], ["gangaji", "강아지"],
	];
	const bad = cases.filter(([r, h]) => convertRomaja(r).text !== h).map(([r, h]) => `${r} → ${convertRomaja(r).text} (want ${h})`);
	assert.deepEqual(bad, []);
});

test("vocabulary words help", () => {
	const extra = new Set(["고양이"]);
	assert.equal(convertRomaja("goyangi", { extraWords: extra }).text, "고양이");
});

test("English in a mixed selection is left alone", () => {
	const cases: [string, string][] = [
		["I want some kimchi", "I want some 김치"],
		["jeoneun haksaeng-ieyo but i am tired", "저는 학생이에요 but i am tired"],
		["go home", "go home"],
		["Korean: annyeonghaseyo", "Korean: 안녕하세요"],
		["man won", "만 원"],
		["na-do gayo", "나도 가요"],
		["bab meogeoyo", "밥 먹어요"],
	];
	const bad = cases.filter(([r, w]) => convertRomaja(r).text !== w).map(([r, w]) => `${r} → ${convertRomaja(r).text} (want ${w})`);
	assert.deepEqual(bad, []);
});
