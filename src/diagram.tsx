import { ui } from "./locale";
import { useState, useEffect, useMemo } from "react";
import type { DocumentTab } from "./editor";
import { AI } from "./ai";
import { Divider } from "./resize";
import { blocks } from "./prose";
import { diagram, svgUrl, png } from "./render";
const templates: Record<string, string> = {
  Flusso:
    ui("flowchart TD\n  A([Inizio]) --> B{Approvato?}\n  B -->|Sì| C[Pubblica]\n  B -->|No| D[Revisiona]\n  D --> B"),
  Sequenza:
    ui("sequenceDiagram\n  Utente->>Server: Richiesta\n  Server-->>Utente: Risposta"),
  Classi:
    ui("classDiagram\n  Repository *-- Documento\n  Documento : +String titolo\n  Documento : +salva()"),
  Stati:
    ui("stateDiagram-v2\n  [*] --> Bozza\n  Bozza --> Pubblicato\n  Pubblicato --> [*]"),
  "Entità e relazioni": ui("erDiagram\n  AUTORE ||--o{ LIBRO : scrive"),
  Gantt:
    ui("gantt\n  title Progetto\n  dateFormat YYYY-MM-DD\n  Analisi :a, 2026-01-01, 3d\n  Sviluppo :after a, 5d"),
  "Mappa mentale":
    ui("mindmap\n  root((Progetto))\n    Obiettivi\n    Risorse\n    Attività"),
};
export function Diagram({
  tab,
  close,
}: {
  tab: DocumentTab;
  close: () => void;
}) {
  const [ai, setAi] = useState<"generate" | "repair">();
  const source = tab.text;
  const ranges = useMemo(() => blocks(source), [source]);
  const diagrams = ranges.filter((b) => b.mermaid && !b.nested);
  const cursor = tab.view.state.selection.main.head;
  const [index, select] = useState(() =>
    tab.mode === "read"
      ? diagrams.length
        ? 0
        : -1
      : diagrams.findIndex((b) => b.from <= cursor && cursor < b.to),
  );
  const block = diagrams[index];
  const initial = block?.code ?? templates.Flusso;
  const [code, edit] = useState(initial),
    [result, set] = useState({ code: "", svg: "", error: "" }),
    [zoom, scale] = useState(1),
    [error, fail] = useState("");
  const svg = result.code === code ? result.svg : "";
  function discard() {
    return (
      code === initial || window.confirm(ui("Scartare le modifiche al diagramma?"))
    );
  }
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (!ai && e.key === "Escape" && discard()) close();
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  });
  useEffect(() => {
    let valid = true;
    const timer = setTimeout(async () => {
      try {
        if (!code.trim()) throw Error(ui("Inserisci il codice Mermaid"));
        const svg = await diagram(code);
        if (valid) set({ code, svg, error: "" });
      } catch (e) {
        if (valid) set({ code, svg: "", error: String(e) });
      }
    }, 300);
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [code]);
  function apply() {
    if (!svg || tab.text !== source) return;
    const inside = ranges.find((b) => b.from <= cursor && cursor < b.to);
    const from =
      block?.from ??
      (tab.mode === "read" ? source.length : (inside?.to ?? cursor));
    const to = block?.to ?? from;
    const marker = block?.marker || "```";
    const fence = marker[0].repeat(
      (code.match(/`+|~+/g) || []).reduce(
        (max, s) => Math.max(max, s.length + 1),
        marker.length,
      ),
    );
    const insert =
      (from && !source.slice(0, from).endsWith("\n") ? "\n" : "") +
      fence +
      "mermaid\n" +
      code.replace(/\n$/, "") +
      "\n" +
      fence +
      (to < source.length || source.endsWith("\n") ? "\n" : "");
    tab.view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      scrollIntoView: true,
    });
    close();
  }
  if (ai)
    return (
      <AI
        tab={tab}
        current={code}
        repair={ai === "repair" ? result.error : undefined}
        close={() => setAi(undefined)}
        onDiagram={(value) => {
          edit(value);
          setAi(undefined);
        }}
      />
    );
  return (
    <div className="veil">
      <div
        className="panel diagram"
        role="dialog"
        aria-modal="true"
        aria-label={ui("Editor Mermaid")}
      >
        <div className="bar">
          <h2>Mermaid</h2>
          <select
            aria-label={ui("Diagramma")}
            value={index}
            onChange={(e) => {
              if (discard()) {
                const n = Number(e.target.value);
                select(n);
                edit(diagrams[n]?.code ?? templates.Flusso);
              }
            }}
          >
            <option value={-1}>{ui("Nuovo diagramma")}</option>
            {diagrams.map((b, n) => (
              <option key={n} value={n}>
                {ui("Riga")} {tab.view.state.doc.lineAt(b.from).number} ·{" "}
                {b.code.split("\n")[0].slice(0, 32)}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              if (discard()) close();
            }}
          >
            {ui("Annulla")}
          </button>
          <button className="primary" disabled={!svg} onClick={apply}>
            {block ? ui("Aggiorna diagramma") : ui("Inserisci diagramma")}
          </button>
        </div>
        <div className="models">
          <button onClick={() => setAi("generate")}>{ui("Genera con IA")}</button>
          {result.error && result.code === code && (
            <button onClick={() => setAi("repair")}>{ui("Correggi con IA")}</button>
          )}
          {ui("Modelli")}{" "}
          {Object.entries(templates).map(([name, value]) => (
            <button
              key={name}
              onClick={() => {
                if (
                  !code ||
                  Object.values(templates).includes(code) ||
                  discard()
                )
                  edit(value);
              }}
            >
              {ui(name)}
            </button>
          ))}
        </div>
        <div className="canvas">
          <textarea
            autoFocus
            aria-label={ui("Codice Mermaid")}
            spellCheck={false}
            value={code}
            onChange={(e) => edit(e.target.value)}
          />
          <Divider pane="diagram" />
          <div className="drawing">
            {svg ? (
              <img
                src={svgUrl(svg)}
                alt={ui("Anteprima Mermaid")}
                style={{ width: zoom * 100 + "%" }}
              />
            ) : result.code === code && result.error ? (
              <pre role="alert">{result.error}</pre>
            ) : (
              ui("Anteprima…")
            )}
          </div>
        </div>
        <div className="bar">
          <span className="grow">
            {error ||
              (block
                ? ui("Modifica del blocco esistente")
                : tab.mode === "read"
                  ? ui("Inserimento a fine documento")
                  : ui("Inserimento al cursore"))}
          </span>
          <button onClick={() => scale(Math.max(0.25, zoom - 0.25))}>−</button>
          <button onClick={() => scale(1)}>{zoom * 100}%</button>
          <button onClick={() => scale(Math.min(4, zoom + 0.25))}>+</button>
          {["SVG", "PNG"].map((f) => (
            <button
              key={f}
              disabled={!svg}
              onClick={async () => {
                try {
                  await window.mark3.graphic(
                    f,
                    f === "SVG" ? svg : await png(svg),
                  );
                } catch (e) {
                  fail(String(e));
                }
              }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
