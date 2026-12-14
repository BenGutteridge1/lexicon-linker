import { test } from "node:test";
import assert from "node:assert/strict";
import { convertRomaji, RomajiOptions } from "../src/japanese/romaji";

const base: RomajiOptions = { target: "hiragana", punctuation: true, removeSpaces: true, katakanaLongVowelMark: true };
const h = (s: string, o: Partial<RomajiOptions> = {}) => convertRomaji(s, { ...base, ...o }).text;
const k = (s: string) => h(s, { target: "katakana" });
const a = (s: string) => h(s, { target: "auto" });

const cases: [string, string][] = [
	["watashi wa gakusei desu.", "わたしはがくせいです。"],
	["watashi wa", "わたしは"],
	["kore wa nan desu ka?", "これはなんですか？"],
	["kyou wa?", "きょうは？"],
	["kawaii", "かわいい"],
	["wakarimasu", "わかります"],
	["gakkou e ikimasu", "がっこうへいきます"],
	["sushi o tabemasu", "すしをたべます"],
	["sushi wo tabemasu", "すしをたべます"],
	["konnichiwa", "こんにちは"],
	["konbanwa!", "こんばんは！"],
	["dewa mata", "ではまた"],
	["nihon niwa yama ga ooi", "にほんにはやまがおおい"],
	["watashi no niwa wa hiroi", "わたしのにわはひろい"],
	["tabete wa ikenai", "たべてはいけない"],
	["ii wa yo", "いいわよ"],
	["iku wa.", "いくわ。"],
	["kirei da wa ne", "きれいだわね"],
	["shinbun", "しんぶん"],
	["shimbun", "しんぶん"],
	["sempai", "せんぱい"],
	["kon'ya", "こんや"],
	["konya", "こんや"],
	["shin'ichi", "しんいち"],
	["onna", "おんな"],
	["konnichi", "こんにち"],
	["zannen", "ざんねん"],
	["kitte", "きって"],
	["matcha", "まっちゃ"],
	["Tōkyō", "とうきょう"],
	["ōkii", "おおきい"],
	["tōi", "とおい"],
	["sensei", "せんせい"],
	["onēsan", "おねえさん"],
	["o-cha", "おちゃ"],
	["Tanaka-san", "たなかさん"],
	["watashiwa", "わたしは"],
	["e? hontou?", "え？ほんとう？"],
	["tsukue", "つくえ"],
	["chiisai", "ちいさい"],
	["kyuuri", "きゅうり"],
	["**watashi** wa", "**わたし**は"],
	["said watashi wa", "said わたしは"],
	["jisho", "じしょ"],
	["tsuzuku", "つづく"],
	
	["kanji", "かんじ"],
	["sore wa ii desu ne.", "それはいいですね。"],
	["anata wa nihonjin desu ka", "あなたはにほんじんですか"],
	["boku wa ringo ga suki da", "ぼくはりんごがすきだ"],
];
test("hiragana conversion", () => {
	const bad = cases.filter(([i, o]) => h(i) !== o).map(([i, o]) => `${i} → ${h(i)} (want ${o})`);
	assert.deepEqual(bad, []);
});
test("katakana conversion", () => {
	assert.equal(k("koohii"), "コーヒー");
	assert.equal(k("kōhī"), "コーヒー");
	assert.equal(k("paatii"), "パーティー");
	assert.equal(k("konpyuutaa"), "コンピューター");
	assert.equal(k("fooku"), "フォーク");
	assert.equal(k("ra-men"), "ラーメン");
	assert.equal(k("wookuman"), "ウォークマン");
	assert.equal(k("chiizu"), "チーズ");
});
test("auto mode", () => {
	assert.equal(a("terebi o mimasu"), "テレビをみます");
	assert.equal(a("koohii o nomimasu"), "コーヒーをのみます");
	assert.equal(a("kōhī ga suki"), "コーヒーがすき");
	assert.equal(a("watashi wa PIZA ga suki"), "わたしはピザがすき");
	assert.equal(a("faito"), "ファイト");
	assert.equal(a("Tōkyō e ikimasu"), "とうきょうへいきます");
	assert.equal(a("ra-men"), "ラーメン");
	assert.equal(a("ringo"), "りんご");
	assert.equal(a("pan to gyuunyuu"), "パンとぎゅうにゅう");
});
test("leaves non-romaji alone", () => {
	const r = convertRomaji("hello world", base);
	assert.deepEqual(r.skipped, ["hello", "world"]);
	assert.equal(r.text, "hello world");
});
test("zu/ji spellings", () => {
	assert.equal(h("tsuzukeru"), "つづける");
	assert.equal(h("hanaji"), "はなぢ");
	assert.equal(h("chijimu"), "ちぢむ");
	assert.equal(h("chijin"), "ちじん");
	assert.equal(h("mizu"), "みず");
	const r = convertRomaji("kizukimashita", base);
	assert.equal(r.text, "きづきました");
	assert.equal(r.notes.length, 1);
});

test("small kana and IME spellings", () => {
	const cases: [string, string][] = [
		["la", "ぁ"], ["ltsu", "っ"], ["lyo", "ょ"], ["xtsu", "っ"], ["kixyu", "きゅ"],
		["kon'nichiwa", "こんにちは"], ["kinyoubi", "きんようび"], ["honya", "ほんや"], ["genin", "げんいん"],
		["kinen", "きねん"], ["kore wa [hon] desu.", "これは「ほん」です。"],
	];
	const bad = cases.filter(([r, w]) => h(r) !== w).map(([r, w]) => `${r} → ${h(r)} (want ${w})`);
	assert.deepEqual(bad, []);
	assert.equal(h("hello"), "hello"); // l is not doubled into っ
});

test("katakana small vowels and particles", () => {
	const cases: [string, string][] = [
		["dyuetto", "デュエット"], ["suwetaa", "スウェター"], ["kafee", "カフェー"], ["fooku", "フォーク"],
		["watashi wa robotto desu", "ワタシハロボットデス"], ["kore wo kudasai", "コレヲクダサイ"],
	];
	const bad = cases.filter(([r, w]) => k(r) !== w).map(([r, w]) => `${r} → ${k(r)} (want ${w})`);
	assert.deepEqual(bad, []);
	assert.equal(a("disuku"), "ディスク");
	assert.equal(a("hanadi"), "はなぢ");
});

test("English in a mixed selection is left alone", () => {
	const cases: [string, string][] = [
		["I want some sushi", "I want some すし"],
		["I made sushi", "I made すし"],
		["take some time", "take some time"],
		["Japanese: kore wa hon desu", "Japanese: これはほんです"],
		["watashi wa gakusei desu. I am a student.", "わたしはがくせいです。I am a student."],
		["eki made ikimasu", "えきまでいきます"],
		["kite kudasai", "きてください"],
		["kore to sore", "これとそれ"],
		["kare wa hero desu", "かれはへろです"],
		["some", "そめ"], // a word selected on its own is always converted
	];
	const bad = cases.filter(([r, w]) => h(r) !== w).map(([r, w]) => `${r} → ${h(r)} (want ${w})`);
	assert.deepEqual(bad, []);
	for (const w of ["like", "line", "lake", "tile", "rule"]) assert.equal(h(w), w);
	for (const [r, w] of [["kilya", "きゃ"], ["fula", "ふぁ"], ["teli", "てぃ"], ["shile", "しぇ"]]) assert.equal(h(r), w);
});
