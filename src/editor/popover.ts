import { App, Keymap, TFile, setIcon, setTooltip } from "obsidian";
import type { EditorView } from "@codemirror/view";
import type { Match, Term } from "../vocab/matcher";

export interface PopoverActions {
	link(term: Term): void;
	dismiss(): void;
}

export const HOVER_SOURCE = "lexicon-linker";

/** Small floating card shown under a highlighted word: where it would link, plus link / dismiss buttons. */
export class LinkPopover {
	private el: HTMLElement;
	private cleanup: (() => void)[] = [];
	private static current: LinkPopover | null = null;

	constructor(private app: App, private view: EditorView, private match: Match, private sourcePath: string, private actions: PopoverActions, color: string) {
		LinkPopover.current?.close();
		LinkPopover.current = this;
		this.el = activeDocument.body.createDiv({ cls: "lexicon-linker-popover" });
		this.el.setAttr("role", "dialog");
		this.el.setCssProps({ "--lexicon-linker-color": color });
		this.render();
		this.position();
		this.listen();
	}

	static closeAll() {
		LinkPopover.current?.close();
	}

	private render() {
		const { el, match } = this;
		const terms = match.terms;
		terms.forEach((term, i) => {
			const row = el.createDiv({ cls: "lexicon-linker-row" });
			const target = row.createDiv({ cls: "lexicon-linker-target" });
			const file = this.app.vault.getFileByPath(term.path);
			setIcon(target.createSpan({ cls: "lexicon-linker-icon" }), "book-open");
			target.createSpan({ cls: "lexicon-linker-title", text: term.title });
			if (term.subpath) {
				setIcon(target.createSpan({ cls: "lexicon-linker-sep" }), "chevron-right");
				target.createSpan({ cls: "lexicon-linker-sub", text: term.subpath });
			}
			setTooltip(target, term.path.replace(/\.md$/, "") + (term.subpath ? " › " + term.subpath : ""), { placement: "top" });
			target.addEventListener("mouseover", (evt) => {
				if (!file) return;
				this.app.workspace.trigger("hover-link", {
					event: evt,
					source: HOVER_SOURCE,
					hoverParent: { hoverPopover: null },
					targetEl: target,
					linktext: term.path + (term.subpath ? "#" + term.subpath : ""),
					sourcePath: this.sourcePath,
				});
			});
			target.addEventListener("click", (evt) => {
				if (!(file instanceof TFile)) return;
				this.close();
				void this.app.workspace.getLeaf(Keymap.isModEvent(evt)).openFile(file, term.subpath ? { eState: { subpath: "#" + term.subpath } } : undefined);
			});

			const linkBtn = row.createEl("button", { cls: "clickable-icon lexicon-linker-btn mod-link" });
			setIcon(linkBtn, "link");
			setTooltip(linkBtn, "Create link", { placement: "top" });
			linkBtn.addEventListener("click", () => {
				this.close();
				this.actions.link(term);
			});
			if (i === 0) {
				const dismiss = row.createEl("button", { cls: "clickable-icon lexicon-linker-btn mod-dismiss" });
				setIcon(dismiss, "x");
				setTooltip(dismiss, "Dismiss here", { placement: "top" });
				dismiss.addEventListener("click", () => {
					this.close();
					this.actions.dismiss();
				});
			} else {
				row.createDiv({ cls: "lexicon-linker-btn-spacer" });
			}
		});
	}

	private position() {
		const coords = this.view.coordsAtPos(this.match.from);
		if (!coords) return this.close();
		const rect = this.el.getBoundingClientRect();
		const margin = 6;
		// above the word; below it only when there's no room above
		let top = coords.top - rect.height - margin;
		if (top < margin) top = coords.bottom + margin;
		let left = coords.left - 6;
		left = Math.min(left, window.innerWidth - rect.width - margin);
		this.el.style.setProperty("--lexicon-linker-top", `${Math.max(margin, top)}px`);
		this.el.style.setProperty("--lexicon-linker-left", `${Math.max(margin, left)}px`);
	}

	private listen() {
		const onDown = (e: MouseEvent) => {
			if (this.el.contains(e.target as Node)) return;
			// let a click on another highlighted word open its own popover
			this.close();
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.preventDefault();
				this.close();
				this.view.focus();
			} else if (e.key === "Enter" && this.el.contains(activeDocument.activeElement)) {
				// buttons handle Enter themselves
			}
		};
		const onScroll = () => this.close();
		window.setTimeout(() => activeDocument.addEventListener("mousedown", onDown, true), 0);
		activeDocument.addEventListener("keydown", onKey, true);
		this.view.scrollDOM.addEventListener("scroll", onScroll);
		const onDocChange = () => this.close();
		this.view.dom.addEventListener("input", onDocChange);
		this.cleanup.push(
			() => activeDocument.removeEventListener("mousedown", onDown, true),
			() => activeDocument.removeEventListener("keydown", onKey, true),
			() => this.view.scrollDOM.removeEventListener("scroll", onScroll),
			() => this.view.dom.removeEventListener("input", onDocChange),
		);
	}

	focusFirst() {
		this.el.querySelector<HTMLButtonElement>("button.mod-link")?.focus();
	}

	close() {
		if (LinkPopover.current === this) LinkPopover.current = null;
		for (const fn of this.cleanup) fn();
		this.cleanup = [];
		this.el.remove();
	}
}
