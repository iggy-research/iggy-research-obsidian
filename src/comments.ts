/** Komentarze w edytorze: podświetlony cytat i ramka pod akapitem. Nigdy nie trafiają do pliku. */
import { Range, StateEffect, StateField, Text } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, WidgetType } from "@codemirror/view";

export interface PlacedComment { from: number; to: number; why: string }

export const setComments = StateEffect.define<PlacedComment[]>();
const dropComment = StateEffect.define<PlacedComment>();

class CommentWidget extends WidgetType {
  constructor(readonly c: PlacedComment) { super(); }
  eq(o: CommentWidget) { return o.c === this.c; }
  toDOM(view: EditorView) {
    // Obsidian narzuca zewnętrznemu elementowi display i marginesy, dlatego wygląd ma dopiero ten w środku
    const box = createDiv({ cls: "rmd-comment" }), el = box.createDiv();
    el.createEl("strong", { text: "AI" });
    el.createSpan({ text: this.c.why });
    const close = el.createEl("button", { text: "×", cls: "clickable-icon", attr: { type: "button", "aria-label": "Remove comment" } });
    close.onmousedown = (e) => e.preventDefault(); // kursor zostaje w tekście
    close.onclick = () => view.dispatch({ effects: dropComment.of(this.c) });
    return box;
  }
  ignoreEvent() { return true; }
}

/**
 * Koniec bloku, pod którym staje ramka. Callout, cytat i tabelę Live Preview podmienia w całości,
 * więc ramka w ich środku byłaby niewidoczna.
 */
export function blockEnd(doc: Text, pos: number): number {
  let line = doc.lineAt(pos);
  const mark = /^\s*([>|])/.exec(line.text)?.[1];
  while (mark && line.number < doc.lines) {
    const next = doc.line(line.number + 1);
    if (!next.text.trimStart().startsWith(mark)) break;
    line = next;
  }
  return line.to;
}

export const commentField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    if (tr.docChanged) {
      // otwarcie innej notatki podmienia całą treść: komentarze do poprzedniej znikają
      let whole = false;
      tr.changes.iterChangedRanges((from, to) => { whole ||= from === 0 && to === tr.startState.doc.length; });
      deco = whole ? Decoration.none : deco.map(tr.changes);
    }
    for (const e of tr.effects) {
      if (e.is(dropComment)) deco = deco.update({ filter: (_f, _t, d) => (d.spec as { c?: PlacedComment }).c !== e.value });
      if (!e.is(setComments)) continue;
      const out: Range<Decoration>[] = [];
      for (const c of e.value) {
        if (c.to > c.from) out.push(Decoration.mark({ class: "rmd-quote", c }).range(c.from, c.to));
        out.push(Decoration.widget({ widget: new CommentWidget(c), block: true, side: 1, c }).range(blockEnd(tr.state.doc, c.to)));
      }
      deco = Decoration.set(out, true);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export const commentCount = (view: EditorView) => {
  let n = 0;
  const set = view.state.field(commentField, false);
  set?.between(0, view.state.doc.length, (_f, _t, d) => { if ((d.spec as { widget?: unknown }).widget) n++; });
  return n;
};
