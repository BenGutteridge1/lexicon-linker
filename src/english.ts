// Common English words that also read as romaji or romaja ("some" → そめ, "but" → 붓).
// In a selection with several words, these are left as English when the words around
// them are English too. Generated from a list of common English words, keeping only
// those one of the converters would accept.
const WORDS = `
japan japanese chinese korean america american europe london paris tokyo seoul
a about above again age agenda ago agree ah aha ahead air alone along also am amen among an anger animal
another answer anyone appear are area arrive as at ate audio auto bad bag bake ban banana base basic be bear
beat beaten bed bee been before beg began begin being beside bet better between bid big bin bit bite bitten
boat bog bone book boss bottom bug built bun bus business but change choose chosen dad data date dead deal
dear deep demon did die dig dime dine dinner dip diva dive do does dog dollar dome done door dot dude due dug
dune duo during dye each ear eat eaten echo edge ego either else enter even eye fade fame fan fate fee figure
fin fine fire five fume fun fuse future game gas gate gave gaze get give given go gob god goes going golden
gone good got gotten guess gum gun had hair hang happen has hat hate have he head hear heat heaven hello help
hen her here hero hi hid hidden hide him hip hire his hit hive hog hole home hop hope hose hot hotel hour
house hug huge hum human hung hut i idea image imagine in inside into iron is it jet job jog join joke judge
jug june keep kid king kiss kit kitchen kite lake lane language late later lead led leg lemon less let letter
lid lie like lime line lion lip listen lobe log long look lose lot loud machine mad made mafia main make male
mama man mango map mate matter maze me mean meat media meet member memo men mere met mile mine minute miss
mister mob mode mom mood moon mop more mother mountain move movie much mud mug mule music mute nag name nap
nation near need net nine no nod node none noon nor nose not note nothing nude number nun nut oh oil ok omen
on one onion open opera or other our out oven pad page paid pain pair pan papa paper pass pea pen people per
pet piano pig pin pine pipe pit pole poor pop pope pose pot potato power pub public pup put radio rag rage
rain raise ran rate rather reach read real reason red remember rib rich rid ridden ride rim ring rip rise
risen road rob robe rod rode role room rope rose rot rub rude rug ruin rule rum run rune sad safe sag saga
said sake sale salmon same sane sat save sea season seat see seed seem seen sense set seven shade shame shape
share she shine ship shoe side sin sing sip sir sister sit site size so sob sod sofa solo some someone
something son song soon sore such sudden sugar suit sum summer sun supper sure sweet swim table tad tag take
taken tan tap tar taste tea teach team ten tide tie time tin tip tire to toe together tomato tome ton tone
too took top tore total touch tub tuba tube tug tune two uh um under union until up upon us use usual van
vase veto via video vine vote wag wait wake war was water wave we wear weather web wed week were wet wide
wife wig win wine winter wit woke woken woman women won wonder wood wooden wore year yes yet yo you young
your yum zero zone
`;

export const ENGLISH_WORDS: ReadonlySet<string> = new Set(WORDS.split(/\s+/).filter(Boolean));

export interface GuardWord {
	/** the converter can read it */
	valid: boolean;
	/** a common English word */
	english: boolean;
	/** also a common word in the target language (made まで, go 고) */
	native: boolean;
	/** a sentence or line break comes before it */
	breakBefore: boolean;
	/** how strongly a valid, non-English word suggests the target language (default 1);
	 * negative when it looks English */
	weight?: number;
	/** always English in a selection of several words (the pronoun "I") */
	forceEnglish?: boolean;
}

/**
 * Which words to leave as English. A common English word is converted only when
 * the words near it in the same sentence look like romaji/romaja; a word common in
 * both languages is converted unless they look English. A single selected word is
 * always converted: selecting it on its own says you mean it.
 */
export function leaveAsEnglish(words: GuardWord[]): boolean[] {
	const out = words.map(() => false);
	if (words.length < 2) return out;
	const vote = (w: GuardWord) =>
		w.forceEnglish || !w.valid ? -1 : w.english ? (w.native ? 0 : -1) : w.weight ?? 1;
	for (let i = 0; i < words.length; i++) {
		const w = words[i];
		if (w.forceEnglish) { out[i] = true; continue; }
		const englishLike = w.english || (w.weight ?? 1) < 0;
		if (!w.valid || !englishLike) continue;
		let score = 0;
		let englishSeen = false;
		// the nearest word on each side that points one way or the other
		const nearest: number[] = [];
		const side = (from: number, step: 1 | -1) => {
			let found = false;
			for (let j = from, n = 0; j >= 0 && j < words.length && n < 3; j += step, n++) {
				if ((step === 1 ? words[j] : words[j + 1]).breakBefore) break;
				const v = vote(words[j]);
				score += v;
				if (v < 0) englishSeen = true;
				if (!found && v !== 0) { nearest.push(v); found = true; }
			}
		};
		side(i - 1, -1);
		side(i + 1, 1);
		if (w.native) {
			// common in both languages: English only when the sentence around it is
			out[i] = score < 0 || (score === 0 && englishSeen) || (nearest.length > 0 && nearest.every((v) => v < 0));
		} else {
			// English word: stays English next to other English, or without support
			out[i] = score <= 0 || nearest.some((v) => v < 0);
		}
	}
	return out;
}
