import { ui } from "./locale";
import { useEffect, useRef, useState } from "react";
import type { DocumentTab } from "./editor";
import type { Generation } from "../desktop/llm";
import { aiSettings, useSavedKey } from "./modelSettings";
import { cloudProvider } from "../desktop/providers";
import { diagram, svgUrl, markup } from "./render";
import { blocks } from "./prose";
import { Divider } from "./resize";

export type Fix = { from: number; to: number; reason: string };
function unwrap(text: string, mermaid: boolean) {
  const m = text.match(/^\s*```(\w*)[ \t]*\n([\s\S]*?)\n```\s*$/);
  return m && (mermaid || /^(markdown|md)$/i.test(m[1])) ? m[2] : text;
}
export function AI({
  tab,
  close,
  fix,
  current,
  onDiagram,
  repair,
}: {
  repair?: string;
  tab: DocumentTab;
  close: () => void;
  fix?: Fix;
  current?: string;
  onDiagram?: (source: string) => void;
}) {
  const [{ revision, source, from, to }] = useState(() => {
    const selection = tab.view.state.selection.main;
    const area =
      fix ??
      (tab.mode === "read"
        ? { from: tab.text.length, to: tab.text.length }
        : selection);
    return {
      revision: tab.revision,
      source: tab.text,
      from: area.from,
      to: area.to,
    };
  });
  const original = source.slice(from, to);
  const [config] = useState(() => aiSettings());
  const provider = cloudProvider(config.profile);
  const { saved } = useSavedKey(config);
  const missingKey = !!provider && !config.key.trim() && !saved;
  const [busy, wait] = useState(""),
    [error, fail] = useState(""),
    [status, info] = useState("");
  const [kind, choose] = useState<Generation["kind"]>(
    onDiagram ? "mermaid" : "markdown",
  );
  const [type, setType] = useState("");
  const [prompt, ask] = useState(
    repair
      ? ui("Correggi il diagramma Mermaid mantenendo i nodi e le relazioni. Errore del parser: ") +
          repair.slice(0, 800)
      : fix
        ? ui("Correggi solo il problema indicato. Mantieni lingua, senso, indentazione e formattazione. Restituisci tutto il passaggio corretto senza spiegazioni.\n") +
          fix.reason
        : "",
  );
  const [scope, include] = useState(repair ? "diagram" : fix ? "fix" : "none");
  const [draft, edit] = useState(""),
    [render, preview] = useState({ text: "", url: "", error: "" });
  const pending = useRef(false);
  const mermaid = kind === "mermaid";
  const context =
    scope === "file"
      ? source
      : scope === "diagram"
        ? (current ?? "")
        : scope === "none"
          ? ""
          : original;
  const svg = render.text === draft ? render.url : "";
  function dismiss() {
    if (
      (draft || busy) &&
      !window.confirm(ui("Chiudere e scartare la proposta IA?"))
    )
      return;
    close();
  }
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") dismiss();
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  });
  useEffect(
    () => () => {
      if (pending.current) window.mark3.cancelLlm();
    },
    [],
  );
  useEffect(() => {
    if (!mermaid || !draft.trim()) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const svg = await diagram(draft);
        if (active) preview({ text: draft, url: svgUrl(svg), error: "" });
      } catch (e) {
        if (active) preview({ text: draft, url: "", error: String(e) });
      }
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [draft, mermaid]);
  async function request(repairDraft = false) {
    if (pending.current) return;
    pending.current = true;
    wait(ui("Generazione…"));
    fail("");
    info("");
    try {
      const instruction = repairDraft
        ? ui("Correggi il diagramma senza cambiare nodi o relazioni. Errore del parser: ") +
          render.error.slice(0, 800)
        : mermaid && type
          ? type + " · " + prompt
          : prompt;
      const result = await window.mark3.llm(config, {
        kind,
        prompt: instruction,
        context: repairDraft ? draft : context,
      });
      if (result.error) fail(result.error);
      if (result.text) {
        edit(unwrap(result.text, mermaid));
        if (result.truncated)
          info(ui("Risposta troncata dal modello. Controlla prima di applicare."));
      }
    } catch {
      fail(ui("Errore di comunicazione con il modello."));
    } finally {
      pending.current = false;
      wait("");
    }
  }
  function apply() {
    if (tab.revision !== revision) {
      fail(ui("Il documento è cambiato. Riapri il pannello."));
      return;
    }
    if (onDiagram) {
      onDiagram(draft);
      return;
    }
    let start = from,
      end = to,
      insert = draft;
    if (mermaid) {
      const block = blocks(source).find((b) => b.from <= from && from < b.to);
      if (block && from === to) start = end = block.to;
      const fence = "`".repeat(
        (draft.match(/`+/g) || []).reduce(
          (n, s) => Math.max(n, s.length + 1),
          3,
        ),
      );
      insert =
        (start && source[start - 1] !== "\n" ? "\n" : "") +
        fence +
        "mermaid\n" +
        draft.trim() +
        "\n" +
        fence +
        (end < source.length && source[end] !== "\n" ? "\n" : "");
    } else if (!fix && tab.mode === "read" && source) insert = "\n\n" + draft;
    tab.view.dispatch({
      changes: { from: start, to: end, insert },
      selection: { anchor: start + insert.length },
      scrollIntoView: true,
      userEvent: "input.ai",
    });
    close();
    if (tab.mode !== "read") requestAnimationFrame(() => tab.view.focus());
  }
  return (
    <div className="veil">
      <div
        className="panel ai"
        role="dialog"
        aria-modal="true"
        aria-label={ui("Assistente IA")}
      >
        <div className="bar">
          <h2>
            {fix
              ? ui("Correzione con IA")
              : onDiagram
                ? ui("Mermaid con IA")
                : ui("Assistente IA")}
          </h2>
          {!fix && !onDiagram && (
            <select
              aria-label={ui("Risultato")}
              value={kind}
              disabled={!!busy}
              onChange={(e) => {
                if (!draft || confirm(ui("Scartare la proposta?"))) {
                  choose(e.target.value as Generation["kind"]);
                  edit("");
                }
              }}
            >
              <option value="markdown">{ui("Testo Markdown")}</option>
              <option value="mermaid">{ui("Diagramma Mermaid")}</option>
            </select>
          )}
          <button onClick={dismiss}>{ui("Chiudi")}</button>
        </div>
        <fieldset disabled={!!busy}>
          <div className="ai-row">
            {mermaid && (
              <select
                aria-label={ui("Tipo diagramma")}
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                <option value="">{ui("Tipo automatico")}</option>
                {Object.entries({
                  flowchart: ui("Flusso"),
                  sequenceDiagram: ui("Sequenza"),
                  classDiagram: ui("Classi"),
                  "stateDiagram-v2": ui("Stati"),
                  erDiagram: ui("Entità e relazioni"),
                  gantt: "Gantt",
                  mindmap: ui("Mappa mentale"),
                }).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            )}
            {!fix && (
              <select
                aria-label={ui("Contesto")}
                value={scope}
                onChange={(e) => include(e.target.value)}
              >
                <option value="none">{ui("Solo prompt")}</option>
                {current !== undefined && (
                  <option value="diagram">{ui("Diagramma attuale")}</option>
                )}
                {original && <option value="selection">{ui("Selezione")}</option>}
                <option value="file">{ui("Documento intero")}</option>
              </select>
            )}
            <small>{context.length} {ui("caratteri di contesto")}</small>
          </div>
          {provider && <small>{missingKey
            ? ui("Inserisci la chiave API di ") + provider.name + ui(" in Impostazioni → Assistente IA.")
            : ui("Prompt e contesto saranno inviati a ") + provider.name + ui(". Possono essere applicati costi API.")}</small>}
          {config.profile === "dgx" && (
            <small>
              {ui("Il testo viene inviato al server Custom OpenAI API indicato.")}
              {!config.base.startsWith("https:") &&
                ui(" HTTP non cifra testo o chiave. Usa una rete fidata o HTTPS.")}
            </small>
          )}
          <textarea
            autoFocus
            aria-label="Prompt"
            value={prompt}
            maxLength={15900}
            placeholder={
              mermaid
                ? ui("Descrivi i nodi, le relazioni e il tipo di diagramma…")
                : ui("Che cosa vuoi scrivere?")
            }
            onChange={(e) => ask(e.target.value)}
          />
        </fieldset>
        <div className="bar">
          <span className="grow" role="status">
            {busy ||
              error ||
              (context.length > 100000
                ? ui("Contesto oltre 100.000 caratteri")
                : status ||
                  (config.model.trim() && config.base.trim()
                    ? config.model + " · " + config.base
                    : ui("Scegli server e modello in Impostazioni → Assistente IA.")))}
          </span>
          {!busy && mermaid && render.text === draft && render.error && (
            <button
              disabled={missingKey || !config.model || !config.base || draft.length > 100000}
              onClick={() => request(true)}
            >
              {ui("Correggi bozza con IA")}
            </button>
          )}
          {busy ? (
            <button onClick={() => window.mark3.cancelLlm()}>{ui("Interrompi")}</button>
          ) : (
            <button
              className="primary"
              disabled={
                missingKey || !config.base.trim() ||
                !config.model.trim() ||
                !prompt.trim() ||
                context.length > 100000
              }
              onClick={() => request()}
            >
              {draft ? ui("Rigenera") : ui("Genera")}
            </button>
          )}
        </div>
        <div className="canvas">
          <textarea
            aria-label={ui("Proposta IA")}
            value={draft}
            disabled={!!busy}
            onChange={(e) => edit(e.target.value)}
            placeholder={ui("La proposta modificabile apparirà qui.")}
          />
          <Divider pane="ai" />
          {fix ? (
            <div className="ai-original">
              <strong>{ui("Originale")}</strong>
              <pre>{original}</pre>
            </div>
          ) : mermaid ? (
            <div className="drawing">
              {svg ? (
                <img src={svg} alt={ui("Anteprima IA")} />
              ) : render.text === draft && render.error ? (
                <pre role="alert">{render.error}</pre>
              ) : (
                ui("Anteprima Mermaid")
              )}
            </div>
          ) : (
            <section inert>
              <article
                dangerouslySetInnerHTML={{
                  __html: draft ? markup(draft) : ui("Anteprima Markdown"),
                }}
              />
            </section>
          )}
        </div>
        <div className="bar">
          <small>{ui("Il documento resta invariato fino alla conferma.")}</small>
          <button
            className="primary"
            disabled={
              !!busy ||
              !draft.trim() ||
              (mermaid && !svg) ||
              (!!fix && original === draft)
            }
            onClick={apply}
          >
            {onDiagram
              ? ui("Usa nell’editor Mermaid")
              : fix
                ? ui("Applica correzione")
                : from !== to
                  ? ui("Sostituisci selezione")
                  : tab.mode === "read"
                    ? ui("Aggiungi in fondo")
                    : ui("Inserisci al cursore")}
          </button>
        </div>
      </div>
    </div>
  );
}
