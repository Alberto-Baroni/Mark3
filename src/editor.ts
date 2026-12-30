import { ui } from "./locale";
import { proofMarks } from "./proof";
import { basicSetup, EditorView } from "codemirror";
import {
  EditorSelection,
  EditorState,
  Compartment,
  Prec,
} from "@codemirror/state";
import { documentSearch } from "./search";
import { rectangularSelection } from "@codemirror/view";
import { markdown } from "@codemirror/lang-markdown";
import { oneDark } from "@codemirror/theme-one-dark";
import { openSearchPanel } from "@codemirror/search";

// Reuse CodeMirror's column calculations, including tab stops and short lines.
const [rectangle] = EditorState.create({
  extensions: rectangularSelection(),
}).facet(EditorView.mouseSelectionStyle);

const altSelection = EditorView.mouseSelectionStyle.of((view, start) => {
  const style = rectangle(view, start);
  if (!style) return null;
  const { ranges, mainIndex } = view.state.selection;
  const point = view.posAtCoords({ x: start.clientX, y: start.clientY });
  const hit = ranges.findIndex((r) => r.empty && r.head === point);
  let reduced =
    hit < 0 || ranges.length === 1
      ? null
      : EditorSelection.create(
          ranges.filter((_, i) => i !== hit),
          mainIndex > hit
            ? mainIndex - 1
            : Math.min(mainIndex, ranges.length - 2),
        );
  let dragged = false;
  return {
    update(update) {
      if (reduced && update.docChanged) reduced = reduced.map(update.changes);
      return style.update(update);
    },
    get(event, extend, multiple) {
      if (!dragged)
        dragged =
          Math.hypot(
            event.clientX - start.clientX,
            event.clientY - start.clientY,
          ) >= 3;
      // Ignore small movements during a click. A drag replaces the old cursors.
      if (!dragged && reduced) return reduced;
      return style.get(dragged ? event : start, extend, !dragged || multiple);
    },
  };
});

export class DocumentTab {
  readonly theme = new Compartment();
  readonly view: EditorView;
  onPosition?: () => void;
  disposed = false;
  revision: string = crypto.randomUUID();
  saved: string;
  text: string;
  timer?: number;
  readonly writing = new Compartment();
  mode: "read" | "edit" | "split" | "live";
  constructor(
    public key: string,
    public name: string,
    text: string,
    public id: string | undefined,
    private notify: () => void,
    private error: (msg: string) => void,
    public recovered = false,
  ) {
    this.text = text;
    this.saved = recovered ? "" : text;
    this.mode = id ? "read" : "edit";
    this.view = new EditorView({
      doc: text,
      extensions: [
        basicSetup,
        proofMarks,
        documentSearch,
        Prec.high(altSelection),
        EditorView.domEventHandlers({
          paste: (e, view) => {
            const file = Array.from(e.clipboardData?.files ?? []).find((item) =>
              /^image\/(png|jpeg)$/.test(item.type),
            );
            if (!file) return false;
            e.preventDefault();
            file
              .arrayBuffer()
              .then((data) => window.mark3.pasteImage(this.key, data))
              .then((text) => {
                if (text && view.dom.isConnected)
                  view.dispatch(view.state.replaceSelection(text));
              })
              .catch((e) => this.error(String(e)));
            return true;
          },
        }),
        markdown(),
        EditorView.lineWrapping,
        this.theme.of([]),
        this.writing.of([]),
        EditorView.contentAttributes.of({ "aria-label": ui("Sorgente Markdown") }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged || u.selectionSet) this.onPosition?.();
          if (!u.docChanged) return;
          this.revision = crypto.randomUUID();
          this.text = u.state.doc.toString();
          this.timer ??= window.setTimeout(() => {
            this.timer = undefined;
            this.backup();
          }, 350);
          this.notify();
        }),
      ],
    });
  }
  get dirty() {
    return this.recovered || this.saved !== this.text;
  }
  backup() {
    window.mark3
      .draft(
        this.key,
        this.dirty ? { name: this.name, text: this.text } : undefined,
      )
      .catch((e) => this.error(ui("Bozza non salvata · ") + String(e)));
  }
  attach(parent: HTMLElement, dark: boolean) {
    parent.replaceChildren(this.view.dom);
    this.view.dispatch({
      effects: this.theme.reconfigure(dark ? oneDark : []),
    });
    this.view.requestMeasure();
    if (this.mode !== "read") this.view.focus();
  }
  search() {
    openSearchPanel(this.view);
  }
  destroy() {
    this.disposed = true;
    clearTimeout(this.timer);
    this.view.destroy();
  }
}
