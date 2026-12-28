import { EditorView, Decoration, WidgetType } from "@codemirror/view";
import { StateEffect, StateField, EditorState, Range } from "@codemirror/state";
import { autocompletion, acceptCompletion } from "@codemirror/autocomplete";
import { keymap } from "@codemirror/view";
import { Prec } from "@codemirror/state";
import { markdownSuggestions } from "./completions";
import { markup, enrich, blocks } from "./render";
import { Entry, resolveId } from "../desktop/links";

const columnMode = StateEffect.define<boolean>();
const columns = StateField.define<boolean>({
  create: () => false,
  update(value, transaction) {
    for (const effect of transaction.effects)
      if (effect.is(columnMode)) return effect.value;
    return value;
  },
});

// Alt may be pressed before the editor receives focus, or released outside it.
export function listenForColumns(view: EditorView) {
  function set(active: boolean) {
    if (view.state.field(columns, false) === !active)
      view.dispatch({ effects: columnMode.of(active) });
  }
  function key(event: KeyboardEvent) {
    if (event.key === "Alt" && !event.repeat)
      set(event.type === "keydown" && !event.ctrlKey);
  }
  const reset = () => set(false);
  window.addEventListener("keydown", key);
  window.addEventListener("keyup", key);
  window.addEventListener("blur", reset);
  return () => {
    window.removeEventListener("keydown", key);
    window.removeEventListener("keyup", key);
    window.removeEventListener("blur", reset);
    if (view.dom.isConnected) reset();
  };
}
class Block extends WidgetType {
  constructor(
    readonly raw: string,
    readonly id: string,
    readonly key: string,
    readonly faded: boolean,
  ) {
    super();
  }
  eq(b: Block) {
    return b.raw === this.raw && b.id === this.id && b.faded === this.faded;
  }
  toDOM(view: EditorView) {
    const div = document.createElement("div");
    div.className = "live-block" + (this.faded ? " faded" : "");
    div.innerHTML = markup(this.raw);
    div.dataset.length = String(this.raw.length);
    void enrich(div, this.id, this.key).then(() => view.requestMeasure());
    div.onmousedown = (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      e.preventDefault();
      if ((e.target as Element).closest(".formula")) return;
      const anchor = view.posAtDOM(div);
      view.dispatch({ selection: { anchor } });
      view.focus();
    };
    div.onclick = (e) => e.preventDefault();
    return div;
  }
}
export function writing(
  id: string,
  key: string,
  live: boolean,
  focus: boolean,
  typewriter: boolean,
  entries: Entry[],
) {
  function draw(state: EditorState) {
    const items: Range<Decoration>[] = [];
    // CodeMirror's rectangular selection has a separate range per line.
    if (state.field(columns) || state.selection.ranges.length > 1)
      return Decoration.none;
    const { from, to } = state.selection.main;
    for (const [first, last] of blocks(state.doc.toString())) {
      const start = state.doc.line(first + 1).from,
        end = state.doc.line(Math.min(last, state.doc.lines)).to;
      if (end <= start || (start <= to && end >= from)) continue;
      if (live)
        items.push(
          Decoration.replace({
            block: true,
            widget: new Block(state.sliceDoc(start, end), id, key, focus),
          }).range(start, end),
        );
      else if (focus)
        for (let i = first + 1; i <= last && i <= state.doc.lines; i++)
          items.push(
            Decoration.line({ class: "faded" }).range(state.doc.line(i).from),
          );
    }
    return Decoration.set(items, true);
  }
  return [
    live || focus || typewriter ? columns : [],
    live || focus
      ? StateField.define({
          create: draw,
          update: (d, t) =>
            t.docChanged ||
            t.selection ||
            t.effects.some((e) => e.is(columnMode))
              ? draw(t.state)
              : d,
          provide: (f) => EditorView.decorations.from(f),
        })
      : [],
    typewriter
      ? [
          EditorView.theme({
            ".cm-content": { paddingBlock: "42vh !important" },
          }),
          EditorView.updateListener.of((u) => {
            if (
              (u.selectionSet || u.docChanged) &&
              !u.state.field(columns) &&
              u.state.selection.ranges.length === 1
            )
              requestAnimationFrame(() => {
                if (u.view.dom.isConnected)
                  u.view.dispatch({
                    effects: EditorView.scrollIntoView(
                      u.view.state.selection.main.head,
                      { y: "center" },
                    ),
                  });
              });
          }),
        ]
      : [],
    Prec.high(keymap.of([{ key: "Tab", run: acceptCompletion }])),
    autocompletion({
      override: [
        markdownSuggestions,
        (ctx) => {
          const hit = ctx.matchBefore(/\[\[[^\]\n|]*/);
          if (!hit) return null;
          const [name, section] = hit.text.slice(2).split("#");
          const start = hit.from + 2;
          const end =
            ctx.state.sliceDoc(ctx.pos, ctx.pos + 2) === "]]" ? "" : "]]";
          if (section !== undefined) {
            const target = resolveId(
              id,
              name,
              entries.map((e) => e.id),
              true,
            );
            return {
              from: start + name.length + 1,
              options: (
                entries.find((e) => e.id === target)?.headings ?? []
              ).map((label) => ({ label, apply: label + end })),
            };
          }
          return {
            from: start,
            options: entries.map((e) => ({ label: e.id, apply: e.id + end })),
          };
        },
      ],
    }),
  ];
}
