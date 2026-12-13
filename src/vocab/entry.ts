// Turns one vocabulary note into the terms it should be recognised by.
// Pure logic so it can be tested without Obsidian.

import { japaneseForms, japaneseStem, JaWordType } from "../japanese/conjugate";
import { koreanForms } from "../korean/conjugate";
import { Term, scriptOf } from "./matcher";

export interface NoteInfo {
	path: string;
	title: string;
	content: string;
	aliases: string[];
	readings: string[];
	headings: { text: string; line: number }[];
	/** Word type from frontmatter/tags (ichidan, godan, suru, i-adj, noun …), if given. */
	typeHint?: string;
}

const JA_RUN = /[぀-ヿ㐀-䶿一-鿿々]+/g;
const KO_RUN = /[가-힣]+/g;
const KANA_END = /[ぁ-ヿ]$/;

function normaliseHint(h?: string): JaWordType | undefined {
	if (!h) return undefined;
	const s = h.toLowerCase();
	if (/ichidan|一段|ru-verb|ru verb/.test(s)) return "ichidan";
	if (/godan|五段|u-verb|u verb/.test(s)) return "godan";
	if (/suru|する/.test(s)) return "suru";
	if (/kuru|来る/.test(s)) return "kuru";
	if (/i-adj|い-adj|い形容詞|i adjective/.test(s)) return "i-adj";
	if (/noun|名詞|na-adj|な形容詞|na adjective|expression|particle/.test(s)) return "noun";
	return undefined;
}

/** Where in the note a word appears: the heading containing it, or the nearest heading above it. */
export function locate(note: NoteInfo, surface: string): string | undefined {
	const exact = note.headings.find((h) => h.text.trim() === surface);
	if (exact) return exact.text;
	const lines = note.content.split("\n");
	for (let ln = 0; ln < lines.length; ln++) {
		if (!lines[ln].includes(surface)) continue;
		let best: string | undefined;
		for (const h of note.headings) if (h.line <= ln) best = h.text;
		return best;
	}
	return undefined;
}

export function termsForNote(note: NoteInfo): Term[] {
	const out: Term[] = [];
	const push = (text: string, kind: Term["kind"]) => {
		const t = text.trim();
		if (!t) return;
		const script = scriptOf(t);
		out.push({
			key: script === "latin" ? t.toLowerCase() : t,
			path: note.path,
			title: note.title,
			subpath: kind === "title" ? undefined : locate(note, t),
			kind,
			script,
		});
	};

	const title = note.title.trim();
	const titleScript = scriptOf(title);
	push(title, "title");
	for (const a of note.aliases) push(a, "alias");
	for (const r of note.readings) if (r.trim().length >= 2) push(r, "reading");

	const hint = normaliseHint(note.typeHint);
	if (titleScript === "ja") {
		const bases = [title, ...note.readings.filter((r) => scriptOf(r) === "ja")];
		for (const base of bases) {
			for (const f of japaneseForms(base, hint ?? "auto")) if (f !== base) push(f, "form");
		}
		// forms written in the note itself (conjugation tables, irregular forms)
		const stem = japaneseStem(title);
		if (stem.length) {
			const seen = new Set<string>();
			for (const m of note.content.matchAll(JA_RUN)) {
				const run = m[0];
				if (run.length > stem.length && run.length <= 16 && run.startsWith(stem) && KANA_END.test(run) && !seen.has(run)) {
					seen.add(run);
					push(run, "form");
				}
			}
			// 勉強 with 勉強する in the note → also all する forms
			if (note.content.includes(title + "する")) for (const f of japaneseForms(title + "する", "suru")) push(f, "form");
		}
	} else if (titleScript === "ko") {
		for (const f of koreanForms(title)) if (f !== title) push(f, "form");
		const stem = title.endsWith("다") ? title.slice(0, -1) : title;
		const seen = new Set<string>();
		for (const m of note.content.matchAll(KO_RUN)) {
			const run = m[0];
			if (stem.length && run.length > stem.length && run.length <= 12 && run.startsWith(stem) && !seen.has(run)) {
				seen.add(run);
				push(run, "form");
			}
		}
	}
	// headings that are themselves forms of the word (e.g. "## 食べられる")
	for (const h of note.headings) {
		const t = h.text.trim();
		if (scriptOf(t) !== "latin" && t !== title && titleScript !== "latin" && t.startsWith(title.slice(0, Math.max(1, title.length - 1))))
			push(t, "heading");
	}
	return out;
}
