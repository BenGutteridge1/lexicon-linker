import { test } from "node:test";
import assert from "node:assert/strict";
import { TermIndex } from "../src/vocab/matcher";
import { termsForNote, NoteInfo } from "../src/vocab/entry";
import { japaneseForms } from "../src/japanese/conjugate";
import { koreanForms } from "../src/korean/conjugate";

const note = (title: string, content = "", extra: Partial<NoteInfo> = {}): NoteInfo => ({
	path: `Lexicon/${title}.md`, title, content, aliases: [], readings: [], headings: [], ...extra,
});

function index(...notes: NoteInfo[]) {
	const ix = new TermIndex();
	for (const n of notes) for (const t of termsForNote(n)) ix.add(t);
	return ix;
}
const found = (ix: TermIndex, text: string) => ix.find(text, 0, { skipSingleKana: true }).map((m) => `${m.text}→${m.terms[0].title}`);

test("japanese conjugations", () => {
	const f = japaneseForms("食べる");
	for (const x of ["食べた", "食べない", "食べます", "食べました", "食べて", "食べている", "食べられる", "食べさせる", "食べよう", "食べれば", "食べたい"]) assert.ok(f.includes(x), x);
	const g = japaneseForms("書く");
	for (const x of ["書いた", "書かない", "書きます", "書いて", "書ける", "書こう", "書けば", "書かれる"]) assert.ok(g.includes(x), x);
	const iku = japaneseForms("行く");
	assert.ok(iku.includes("行った") && iku.includes("行って") && !iku.includes("行いた"));
	const kaeru = japaneseForms("帰る");
	assert.ok(kaeru.includes("帰った") && kaeru.includes("帰ります"));
	const takai = japaneseForms("高い");
	for (const x of ["高かった", "高くない", "高くて", "高ければ"]) assert.ok(takai.includes(x), x);
	const benkyou = japaneseForms("勉強する");
	for (const x of ["勉強した", "勉強します", "勉強して", "勉強"]) assert.ok(benkyou.includes(x), x);
	const kuru = japaneseForms("来る");
	for (const x of ["来た", "来ない", "来ます"]) assert.ok(kuru.includes(x), x);
});

test("korean conjugations", () => {
	const f = koreanForms("먹다");
	for (const x of ["먹어요", "먹었어요", "먹습니다", "먹고", "먹는", "먹으면"]) assert.ok(f.includes(x), x);
	const g = koreanForms("가다");
	for (const x of ["가요", "갔어요", "갑니다", "가세요", "갈게요"]) assert.ok(g.includes(x), x);
	const h = koreanForms("공부하다");
	for (const x of ["공부해요", "공부했어요", "공부합니다", "공부"]) assert.ok(h.includes(x), x);
	for (const x of ["봐요", "봤어요"]) assert.ok(koreanForms("보다").includes(x), x);
	for (const x of ["마셔요", "마셨어요"]) assert.ok(koreanForms("마시다").includes(x), x);
	for (const x of ["몰라요", "몰랐어요"]) assert.ok(koreanForms("모르다").includes(x), x);
	for (const x of ["바빠요"]) assert.ok(koreanForms("바쁘다").includes(x), x);
});

test("copula and contractions", () => {
	const ix = index(note("する"), note("静か"), note("食べる"));
	assert.deepEqual(found(ix, "静かでした"), ["静か→静か"]);
	assert.deepEqual(found(ix, "食べさせられた"), ["食べさせられた→食べる"]);
	assert.deepEqual(found(ix, "食べとく"), ["食べとく→食べる"]);
	const ko = index(note("친구"));
	assert.deepEqual(found(ko, "친구에게서"), ["친구에게서→친구"].map((x) => x.replace("에게서", "")));
});

test("matching in text", () => {
	const ix = index(note("食べる"), note("本"), note("日本"), note("먹다"), note("학교"), note("cat"));
	assert.deepEqual(found(ix, "昨日すしを食べました。"), ["食べました→食べる"]);
	assert.deepEqual(found(ix, "日本に行きたい"), ["日本→日本"]);
	assert.deepEqual(found(ix, "本当にありがとう"), []);
	assert.deepEqual(found(ix, "この本を読んだ"), ["本→本"]);
	assert.deepEqual(found(ix, "저는 밥을 먹었어요"), ["먹었어요→먹다"]);
	assert.deepEqual(found(ix, "학교에 가요"), ["학교→학교"]);
	assert.deepEqual(found(ix, "the Cat sat; category"), ["Cat→cat"]);
});

test("forms listed in the note, with link location", () => {
	const n = note("食べる", "# Meaning\nto eat\n## Potential\n食べられる\n## Odd\n食べっぱなし", {
		headings: [{ text: "Meaning", line: 0 }, { text: "Potential", line: 2 }, { text: "Odd", line: 4 }],
	});
	const ix = index(n);
	const m = ix.find("食べっぱなしだ", 0, { skipSingleKana: true });
	assert.equal(m[0].text, "食べっぱなし");
	assert.equal(m[0].terms[0].subpath, "Odd");
	const p = ix.find("もう食べられる", 0, { skipSingleKana: true });
	assert.equal(p[0].terms[0].subpath, "Potential");
	// English definitions inside the note are NOT terms
	assert.deepEqual(found(ix, "I want to eat"), []);
});
