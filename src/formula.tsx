import { ui } from "./locale";
import { useEffect, useRef, useState } from "react";
import { EditorView, minimalSetup } from "codemirror";
import { snippet } from "@codemirror/autocomplete";
import { oneDark } from "@codemirror/theme-one-dark";
import type { MathfieldElement } from "mathlive";
import type { DocumentTab } from "./editor";
import { blocks } from "./prose";
import { typeset } from "./render";
import "./formula.css";

const models = [
  ["a/b", ui("Frazione"), "\\frac{#{1:a}}{#{2:b}}"],
  ["√x", ui("Radice"), "\\sqrt{#{1:x}}"],
  ["xⁿ", ui("Potenza"), "#{1:x}^{#{2:n}}"],
  ["xᵢ", ui("Pedice"), "#{1:x}_{#{2:i}}"],
  ["∑", ui("Sommatoria"), "\\sum_{#{1:i=1}}^{#{2:n}} #{3:a_i}"],
  ["∫", ui("Integrale"), "\\int_{#{1:a}}^{#{2:b}} #{3:f(x)}\\,dx"],
  ["lim", ui("Limite"), "\\lim_{#{1:x}\\to #{2:0}} #{3:f(x)}"],
  ["d/dx", ui("Derivata"), "\\frac{d}{d#{1:x}} #{2:f(x)}"],
  ["[⋯]", ui("Matrice"), "\\begin{bmatrix}#{1:a} & #{2:b} \\\\ #{3:c} & #{4:d}\\end{bmatrix}"],
];
const symbols = {
  π: "pi", α: "alpha", β: "beta", γ: "gamma", θ: "theta", Δ: "Delta",
  "∞": "infty", "±": "pm", "×": "times", "·": "cdot", "≤": "le",
  "≥": "ge", "≠": "ne", "≈": "approx", "→": "to", "∈": "in",
};

export function formulaItems(doc: import("@codemirror/state").Text) {
  const source = doc.toString();
  const items = [];
  let start = source.match(/^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/)?.[0].length ?? 0;
  // Skip inline code, fenced blocks and metadata while preserving document offsets.
  const pattern = /(`+)[^`]*?\1|(?<!\\)\$\$([^$]+?)\$\$|(?<![\\\d$])\$(?![\s$])([^\n$]+?)(?<![\s\\])\$(?![\d$])/g;
  for (const range of [...blocks(source), { from: doc.length, to: doc.length }]) {
    for (const m of source.slice(start, range.from).matchAll(pattern)) {
      if (m[1]) continue;
      const pos = start + m.index!;
      items.push({
        from: pos, to: pos + m[0].length, display: !!m[2],
        value: (m[2] ?? m[3]).trim(), line: doc.lineAt(pos).number,
      });
    }
    start = range.to;
  }
  return items;
}

export function formulaMarkdown(source: string, from: number, to: number, tex: string, display: boolean) {
  const before = source.slice(0, from), after = source.slice(to);
  return display
    ? (before && !before.endsWith("\n") ? "\n\n" : "") +
      "$$\n" + tex + "\n$$" + (after && !after.startsWith("\n") ? "\n\n" : "")
    : (/[\\\d$]$/.test(before) ? " " : "") + "$" + tex + "$" +
      (/^[\d$]/.test(after) ? " " : "");
}

export function previewFormula(tab: DocumentTab, node: HTMLElement, root: HTMLElement) {
  const { doc } = tab.view.state;
  const live = root.classList.contains("live-block");
  const start = live ? tab.view.posAtDOM(root) : 0;
  const end = live ? start + Number(root.dataset.length) : doc.length;
  const tex = (el: HTMLElement) => (el.dataset.tex ?? el.textContent ?? "").trim();
  const value = tex(node);
  const matches = Array.from(root.querySelectorAll<HTMLElement>(".formula"))
    .filter(el => tex(el) === value);
  const items = formulaItems(doc).filter(item =>
    item.from >= start && item.to <= end && item.value === value);
  // Never guess which duplicate to replace if the Markdown and preview disagree.
  if (matches.length === items.length) return items[matches.indexOf(node)]?.from;
}

function targets(tab: DocumentTab, position?: number) {
  const { doc, selection } = tab.view.state;
  const source = doc.toString();
  const { from, to } = tab.mode === "read"
    ? { from: doc.length, to: doc.length } : selection.main;
  const items = formulaItems(doc);
  const index = position !== undefined ? items.findIndex(item => item.from === position) :
    tab.mode === "read" ? -1 :
    items.findIndex(item => from >= item.from && to <= item.to);
  const selected = index < 0 ? source.slice(from, to) : "";
  const fresh = {
    from: index < 0 ? from : items[index].to, to: index < 0 ? to : items[index].to,
    value: selected.trim(), display: tab.mode === "read" || selected.includes("\n"),
  };
  return { source, items, index, fresh };
}

type Props = { tab: DocumentTab; dark: boolean; close: () => void; position?: number };
export function Formula(props: Props) {
  const [data] = useState(() => targets(props.tab, props.position));
  const [index, choose] = useState(data.index);
  return <Draft key={index} {...props} data={data} index={index} choose={choose} />;
}

function Draft({ tab, dark, close, data, index, choose }: Props & {
  data: ReturnType<typeof targets>; index: number; choose: (i: number) => void;
}) {
  const { items, source, fresh } = data;
  const target = items[index] ?? fresh;
  const [value, edit] = useState(target.value);
  const [display, mode] = useState(target.display);
  const [visual, setVisual] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [warning, warn] = useState("");
  const field = useRef<MathfieldElement | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState("");
  const [error, fail] = useState("");
  const tex = value.trim();
  const id = String(display) + tex;

  useEffect(() => {
    // Keep the original source intact until the user actually edits the field.
    setLoaded(false);
    if (visual) {
      let active = true;
      import("./mathfield").then(({ createField }) => {
        if (!active) return;
        const math = createField();
        host.current!.append(math);
        field.current = math;
        math.menuItems = [];
        math.setValue(value, { silenceNotifications: true });
        if (math.errors.length) {
          warn(ui("Questa formula richiede la modalità LaTeX."));
          setVisual(false);
          return;
        }
        math.addEventListener("input", () => edit(math.value));
        math.position = math.lastOffset;
        math.focus();
        // A double click can finish moving focus back to the preview after mount.
        requestAnimationFrame(() => {
          if (active && document.activeElement === document.body) math.focus();
        });
        setLoaded(true);
      }).catch(error => {
        if (!active) return;
        console.error(ui("Caricamento editor visuale"), error);
        warn(ui("Editor visuale non disponibile. Puoi continuare in LaTeX."));
        setVisual(false);
      });
      return () => {
        active = false;
        field.current?.remove();
        field.current = null;
      };
    }
    const view = new EditorView({
      parent: host.current!, doc: value,
      extensions: [
        minimalSetup, dark ? oneDark : [], EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": ui("Formula LaTeX") }),
        EditorView.updateListener.of(u => {
          if (u.docChanged) edit(u.state.doc.toString());
        }),
      ],
      selection: { anchor: value.length },
    });
    editor.current = view;
    view.focus();
    setLoaded(true);
    return () => { view.destroy(); editor.current = null; };
  }, [visual, dark]);

  useEffect(() => {
    const area = preview.current!;
    area.replaceChildren();
    setReady("");
    fail("");
    if (!tex) return;
    if (/\\placeholder\b/.test(tex)) return fail(ui("Completa le caselle vuote della formula."));
    if (tex.includes("$")) return fail(ui("Scrivi solo la formula, senza i delimitatori $."));
    if (!display && tex.includes("\n")) return fail(ui("Per più righe scegli Blocco."));
    let active = true;
    const timer = setTimeout(async () => {
      const node = document.createElement("span");
      node.dataset.display = String(display);
      node.textContent = tex;
      try {
        await typeset(node);
        if (active) {
          area.replaceChildren(node);
          setReady(id);
        }
      } catch (e) {
        if (active) fail(e instanceof Error ? e.message : String(e));
      }
    }, 160);
    return () => { active = false; clearTimeout(timer); };
  }, [tex, display, id]);

  function add(template: string) {
    if (field.current) {
      const math = field.current;
      math.focus();
      const selected = math.getValue(math.selection);
      const wrap = selected && !selected.includes("\\placeholder");
      const latex = template.replace(/#\{\d+:[^}]*\}/g, (_, offset) =>
        wrap && offset === template.indexOf("#{") ? "#0" : "#?");
      math.insert(latex, { format: "latex", selectionMode: "placeholder" });
      edit(math.value);
      return;
    }
    if (!editor.current) return;
    const view = editor.current!;
    const { from, to } = view.state.selection.main;
    snippet(template + "#{0}")(view, { label: "" }, from, to);
    view.focus();
  }
  function discard() {
    return (value === target.value && display === target.display) ||
      window.confirm(ui("Scartare le modifiche alla formula?"));
  }
  function apply() {
    if (ready !== id) return;
    if (tab.view.state.doc.toString() !== source)
      return fail(ui("Il documento è cambiato. Copia la formula e riapri l’editor."));
    const { from, to } = target;
    const insert = formulaMarkdown(source, from, to, tex, display);
    tab.view.dispatch({
      changes: { from, to, insert }, selection: { anchor: from + insert.length },
      scrollIntoView: true, userEvent: "input.formula",
    });
    close();
  }
  return <div className="veil" onKeyDownCapture={e => {
    if (e.key === "Escape" && discard()) close();
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      apply();
    }
  }}>
    <div className="panel equation" role="dialog" aria-modal="true" aria-label={ui("Editor di formule")}>
      <div className="bar">
        <h2>{ui("Formula matematica")}</h2>
        {!!items.length && <select aria-label={ui("Formula da modificare")} value={index}
          onChange={e => { if (discard()) choose(Number(e.target.value)); }}>
          <option value={-1}>{ui("Nuova formula")}</option>
          {items.map((item, i) => <option key={i} value={i}>
            {ui("Riga")} {item.line} · {item.value.slice(0, 40)}
          </option>)}
        </select>}
      </div>
      <div className="bar">
        <strong>{ui("Anteprima")}</strong>
        <div>
          <button aria-pressed={!display} onClick={() => mode(false)}>{ui("In linea")}</button>
          <button aria-pressed={display} onClick={() => mode(true)}>{ui("Blocco")}</button>
        </div>
      </div>
      <div className="equation-output">
        <div ref={preview} />
        {!tex && <small>{ui("Scrivi una formula o scegli un modello")}</small>}
        {error && <span role="alert">{error}</span>}
      </div>
      <div className="bar">
        <div>
          <button aria-pressed={visual} onClick={() => { warn(""); setVisual(true); }}>{ui("Visuale")}</button>
          <button aria-pressed={!visual} onClick={() => setVisual(false)}>LaTeX</button>
        </div>
        <small>{visual ? ui("Clicca nelle caselle o spostati con Tab e le frecce") : ui("Tab passa al campo successivo")}</small>
      </div>
      {warning && <p role="status">{warning}</p>}
      <div className="equation-input" ref={host} aria-busy={!loaded} />
      <div className="equation-keys" role="group" aria-label={ui("Modelli")} onMouseDown={e => e.preventDefault()}>
        {models.map(([icon, name, template]) =>
          <button disabled={!loaded} key={name} title={name} aria-label={name} onClick={() => add(template)}>
            {icon}<small>{name}</small>
          </button>)}
      </div>
      <div className="equation-keys" role="group" aria-label={ui("Simboli")} onMouseDown={e => e.preventDefault()}>
        {Object.entries(symbols).map(([icon, command]) =>
          <button disabled={!loaded} key={command} title={visual ? icon : "\\" + command} onClick={() => add("\\" + command + " ")}>{icon}</button>)}
      </div>
      <div className="bar">
        <small>{tab.mode === "read" && index < 0 ? ui("Inserimento a fine documento") : ui("Ctrl+Invio per confermare")}</small>
        <div>
          <button onClick={() => { if (discard()) close(); }}>{ui("Annulla")}</button>
          <button className="primary" disabled={ready !== id} onClick={apply}>
            {index < 0 ? ui("Inserisci formula") : ui("Aggiorna formula")}
          </button>
        </div>
      </div>
    </div>
  </div>;
}
