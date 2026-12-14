# Lexicon Linker

An Obsidian plugin for language learners. It does two things:

1. **Converts romanised text to native script with a hotkey.** It turns romaji into hiragana or katakana (or picks for you), and Korean romaja into Hangul.
2. **Finds the words you've collected as you write.** It reads your vocabulary folder, marks those words in your other notes with a dotted underline, and lets you turn one into a link with a click. It knows conjugations, so 食べました is found as 食べる and 먹었어요 as 먹다.

## Converting romaji and romaja

Select some text (or put the cursor right after a word) and run one of these commands:

| Command | Example |
|---|---|
| Convert romaji to hiragana | `watashi wa gakusei desu.` → `わたしはがくせいです。` |
| Convert romaji to katakana | `koohii` / `kōhī` → `コーヒー` |
| Convert romaji to kana (hiragana or katakana automatically) | `terebi o mimasu` → `テレビをみます` |
| Convert romaja to Hangul | `jeoneun hangugeo gongbuhaeyo` → `저는 한국어 공부해요` |

Set your own hotkeys in **Settings → Hotkeys** (search for "Lexicon Linker"). The plugin sets no default hotkeys, so it won't clash with yours. The same commands are in the right-click menu when text is selected.

### Japanese: how it gets particles and spelling right

The converter doesn't map letters one by one. It reads each word in context:

- **Particles.** A standalone `wa` is the topic particle は (`watashi wa` → わたしは), but `wa` inside a word stays わ (`kawaii` → かわいい). Sentence-final `wa` after a verb or adjective is わ (`ii wa yo` → いいわよ). Standalone `e` and `o` become へ and を. `wo` is always を.
- **Set phrases.** `konnichiwa` → こんにちは, `konbanwa` → こんばんは, `dewa` → では, `-te wa` → ては. `niwa` is には after a noun but 庭 (にわ) after の. Common words with the particle joined on (`watashiwa`) also work.
- **ん, っ and long vowels.** `kon'ya` → こんや vs `konya` → こにゃ, `konnichi`, `shimbun`/`sempai`, `matcha` → まっちゃ. With macrons, ō becomes おう except in the おお words (`ōkii` → おおきい, `tōi` → とおい), and ē becomes えい except in the ええ words (`onēsan`).
- **ず/づ and じ/ぢ.** `tsuzuku` → つづく, `hanaji` → はなぢ, `chijimu` → ちぢむ.
- **Honorifics.** `Tanaka-san` → たなかさん, `o-cha` → おちゃ.
- Hepburn, Kunrei-shiki and IME (wāpuro) spellings all work, including small kana typed with `x` or `l` (`xtsu`, `lya`). Common words typed without the ん apostrophe come out right (`kinyoubi` → きんようび, `honya` → ほんや), and `[ ]` becomes 「」. Punctuation becomes Japanese punctuation, and the spaces between words are removed (both can be turned off). Markdown such as `**bold**` is kept.
- Anything that isn't valid romaji (an English word, say) is left unchanged, and a notice tells you which words were skipped.
- **English mixed in stays English.** Many English words are also valid romaji ("some" could be そめ). When you convert a selection of several words, a common English word is converted only if the words around it in the same sentence are romaji: `I want some sushi` → I want some すし. Words common in both languages, such as `made` and `kite`, are converted unless the sentence around them is English: `eki made ikimasu` → えきまでいきます. A word you select on its own is always converted. Korean works the same way.

**When it can't be sure, it says so.** A few things can't be decided from romaji alone. For those it picks the likelier reading and shows a "Check:" notice:

- Sentence-final `wa` (わ or は).
- `kizuku` (気づく or 築く).

Writing `oo`/`ou` instead of `ō` is never ambiguous.

### Automatic hiragana or katakana

In automatic mode, a word becomes katakana when any of these is true:

- You wrote it in CAPITALS (`PIZA` → ピザ). This is the guaranteed way.
- It's in the built-in list of about 300 common loanwords, or it's a katakana title in your vocabulary folder.
- It uses sounds only loanwords have: `fa`/`fi`/`fe`/`fo`, `v`, `she`/`je`/`che`, `di`, `dyu`, or a hyphen for a long vowel (`ra-men` → ラーメン).
- You converted it with the katakana command before. The plugin remembers words you convert explicitly. Converting a word with the hiragana command teaches it the opposite. You can edit both lists in settings.

### Korean

Revised Romanization spells words the way they sound, not the way they're written in Hangul. So one romanisation can match several spellings: `meogeoyo` could be 먹어요 or 머거요. The plugin works out every Hangul spelling whose pronunciation matches what you typed, following the standard sound-change rules. Then it picks the one made of real words, using:

- a built-in list of common words, particles and verb endings,
- grammar patterns such as -습니다/-ㅂ니다 and the past tense ㅆ,
- every Korean word in your vocabulary folder, with its conjugations.

So the more words you collect, the more accurate it gets. To force a spelling, mark where a syllable ends with a hyphen: `iss-eoyo` → 있어요, `meok-eoyo` → 먹어요. Two vowels written together are always read as one vowel, as Revised Romanization intends: `wae` → 왜, `nae` → 내 (write `na-e` for 나에).

Informal spellings also work:

- written as heard: `kimchi`, `hakkyo`, `johayo`, `mashisseoyo`, `jal meokgesseumnida`
- written letter by letter: `bab`, `os`, `hapnida`
- McCune–Reischauer, with or without breves: `p'yŏnji`, `pyonji`, `ch'ingu`, `hangŭl`

Spellings that use a different vowel (`hakseng`, `kkut`) are only accepted when they make a word the plugin knows.

## Finding your vocabulary words

1. Set **Vocabulary folder** in settings (default `Lexicon`). Every note in it, including in subfolders, is a word. The note's title is the word in dictionary form, e.g. `Lexicon/Japanese/食べる.md`.
2. In any note outside that folder, the words are marked with gold dots (#D7A322 by default; you can change the colour).
3. Click a marked word. A small card shows where the link would go: 📖 食べる › Potential.
   - 🔗 replaces the word with a link, e.g. `[食べました](食べる.md)`.
   - ✕ dismisses this one place only. The word is still found everywhere else, including elsewhere in the same note.
   - Hover the target to preview the note. Click the target to open it.
4. The **Suggest link for the word at the cursor** command opens the same card from the keyboard.

### What counts as a match

- **The title.** Plus `aliases` and `reading` from the note's frontmatter.
- **Japanese conjugations, generated automatically.** Ichidan and godan verbs, する and 来る, and い-adjectives. For example 食べた, 食べない, 食べます, 食べている, 食べられる, 食べさせる, 書いた, 行った, 高かった and 勉強した. If a verb could be either class (見る vs 帰る), both sets are generated. To pin it down, add `type: ichidan` or `type: godan` (or `type: i-adj` / `noun`) to the frontmatter.
- **Korean conjugations.** 먹어요, 먹었어요, 먹습니다, 가요, 갔어요, 갑니다, 공부해요, 봐요, 마셔요, 몰라요, …, with particles allowed after them (학교에, 사과를).
- **Forms written in the note.** Any Japanese or Korean form in the note that starts with the word's stem is matched too, so you can list irregular forms yourself. English definitions in the note are *not* matched, so "to eat" won't light up everywhere.
- **Where links point.** If the matched form is written under a heading in the vocabulary note, the link points to that heading (`食べる.md#Potential`). Otherwise it points to the note.

Japanese has no spaces, so the plugin uses the system's Japanese word splitter to avoid false matches. 本 isn't found inside 本当, and 日本 isn't found inside 日本語 unless you have a note for it. Words in code, links, URLs and frontmatter are never marked.

### The dotted underline

The dots are larger and more widely spaced than a normal dotted underline. They're drawn a few pixels below the text, beneath where underlines and strikethroughs sit, so another underline can't cover them. They follow the word onto the next line if it wraps.

## Settings

- Vocabulary folder, highlight on/off and colour.
- Link format: Markdown `[text](path)`, Wikilink `[[path|text]]`, or the same as Obsidian's setting.
- Ignore one-letter kana words, so particles aren't marked.
- Folders without highlights.
- Restore dismissed suggestions (per note there's also a command).
- Japanese: punctuation, spaces, ー for long vowels in katakana, learning, and the katakana / always-hiragana word lists.


### Small kana

Some fonts draw small kana (ゃ ゅ ょ っ ァ ィ …) only a little smaller than full-size ones. Under **Settings → Lexicon Linker → Small kana**, you can show them in your accent colour, or in your accent colour and smaller. This works in the editor and in reading view.
## Limitations

- **No highlights in Reading view.** They appear in Live Preview and Source mode, where you write. In Live Preview, Obsidian draws inline HTML such as `<u>word</u>` as one block, so plugins can't mark words inside it until you put the cursor there.
- **Dismissals can come back.** A dismissal is tied to the words just around that spot. If you rewrite the text right next to a dismissed word, the suggestion can return.
- **Romanisation is ambiguous in places.** No converter can be perfect without a full dictionary and grammar. This one handles the common cases exactly and tells you when it had to guess. Japanese and Korean words from your vocabulary folder make it better over time.

## Privacy

Everything runs locally. The plugin makes no network requests and collects no data.

## Development

```bash
npm install
npm test        # converter, conjugation and matching tests
npm run build   # produces main.js
```

## License

MIT
