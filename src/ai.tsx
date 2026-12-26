import { useEffect, useRef, useState } from "react";
import type { DocumentTab } from "./editor";
import type { Settings, Generation } from "../desktop/llm";
import { diagram, svgUrl, markup } from "./render";
import { blocks } from "./prose";
import { Divider } from "./resize";

export const presets = {
  ollama: ["Ollama", "http://127.0.0.1:11434/v1"],
  studio: ["LM Studio", "http://127.0.0.1:1234/v1"],
  dgx: ["DGX Spark · rete privata", ""],
  local: ["Altro server locale", ""],
};
type Profile = Settings["profile"];
export type Fix = { from: number; to: number; reason: string };
const sessionKeys = new Map<string, string>();
export function settings(profile: Profile): Settings {
  const base =
    localStorage.getItem("ai.base." + profile) ?? presets[profile][1];
  return {
    profile,
    base,
    model: localStorage.getItem("ai.model." + profile) || "",
    key: sessionKeys.get(profile + "@" + base) || "",
  };
}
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
  const [config, update] = useState(() => {
    const p = localStorage.getItem("ai.profile") as Profile;
    return settings(Object.hasOwn(presets, p) ? p : "ollama");
  });
  const [models, list] = useState<string[]>([]),
    [busy, wait] = useState(""),
    [error, fail] = useState(""),
    [status, info] = useState("");
  const [kind, choose] = useState<Generation["kind"]>(
    onDiagram ? "mermaid" : "markdown",
  );
  const [type, setType] = useState("");
  const [prompt, ask] = useState(
    repair
      ? "Correggi il diagramma Mermaid mantenendo i nodi e le relazioni. Errore del parser: " +
          repair.slice(0, 800)
      : fix
        ? "Correggi solo il problema indicato. Mantieni lingua, senso, indentazione e formattazione. Restituisci tutto il passaggio corretto senza spiegazioni.\n" +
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
      !window.confirm("Chiudere e scartare la proposta IA?")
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
  function change(next: Settings) {
    update(next);
    info("");
    fail("");
    localStorage.setItem("ai.profile", next.profile);
    if (!/[@?#]/.test(next.base))
      localStorage.setItem("ai.base." + next.profile, next.base);
    localStorage.setItem("ai.model." + next.profile, next.model);
    sessionKeys.set(next.profile + "@" + next.base, next.key);
  }
  async function request(generate: boolean, repairDraft = false) {
    if (pending.current) return;
    pending.current = true;
    wait(generate ? "Generazione…" : "Connessione…");
    fail("");
    info("");
    try {
      const instruction = repairDraft
        ? "Correggi il diagramma senza cambiare nodi o relazioni. Errore del parser: " +
          render.error.slice(0, 800)
        : mermaid && type
          ? type + " · " + prompt
          : prompt;
      const result = await window.mark3.llm(
        config,
        generate
          ? {
              kind,
              prompt: instruction,
              context: repairDraft ? draft : context,
            }
          : undefined,
      );
      if (result.error) fail(result.error);
      if (result.models) {
        list(result.models);
        const model = result.models.find(
          (m) => !/embed|rerank|[:-]cloud$/i.test(m),
        );
        if (model && !config.model) change({ ...config, model });
        info(result.models.length + " modelli disponibili");
      }
      if (result.text) {
        edit(unwrap(result.text, mermaid));
        if (result.truncated)
          info("Risposta troncata dal modello. Controlla prima di applicare.");
      }
    } catch {
      fail("Errore di comunicazione con il modello.");
    } finally {
      pending.current = false;
      wait("");
    }
  }
  function apply() {
    if (tab.revision !== revision) {
      fail("Il documento è cambiato. Riapri il pannello.");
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
        aria-label="Assistente IA"
      >
        <div className="bar">
          <h2>
            {fix
              ? "Correzione con IA"
              : onDiagram
                ? "Mermaid con IA"
                : "Assistente IA"}
          </h2>
          {!fix && !onDiagram && (
            <select
              aria-label="Risultato"
              value={kind}
              disabled={!!busy}
              onChange={(e) => {
                if (!draft || confirm("Scartare la proposta?")) {
                  choose(e.target.value as Generation["kind"]);
                  edit("");
                }
              }}
            >
              <option value="markdown">Testo Markdown</option>
              <option value="mermaid">Diagramma Mermaid</option>
            </select>
          )}
          <button onClick={dismiss}>Chiudi</button>
        </div>
        <fieldset disabled={!!busy}>
          <div className="ai-row">
            <select
              aria-label="Server IA"
              value={config.profile}
              onChange={(e) => {
                list([]);
                change(settings(e.target.value as Profile));
              }}
            >
              {Object.entries(presets).map(([id, [label]]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <input
              aria-label="URL base API"
              value={config.base}
              placeholder="http://192.168.1.50:8000/v1"
              onChange={(e) => {
                list([]);
                change({ ...config, base: e.target.value, key: "", model: "" });
              }}
            />
            <input
              type="password"
              autoComplete="off"
              aria-label="Chiave API"
              placeholder="Chiave facoltativa"
              value={config.key}
              onChange={(e) => change({ ...config, key: e.target.value })}
            />
            <button
              disabled={!config.base.trim()}
              onClick={() => request(false)}
            >
              Carica modelli
            </button>
          </div>
          <div className="ai-row">
            <input
              aria-label="Modello"
              value={config.model}
              placeholder="ID modello"
              onChange={(e) => change({ ...config, model: e.target.value })}
            />
            {models.length > 0 && (
              <select
                aria-label="Modelli disponibili"
                value=""
                onChange={(e) => change({ ...config, model: e.target.value })}
              >
                <option disabled value="">
                  Scegli modello
                </option>
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
            {mermaid && (
              <select
                aria-label="Tipo diagramma"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                <option value="">Tipo automatico</option>
                {Object.entries({
                  flowchart: "Flusso",
                  sequenceDiagram: "Sequenza",
                  classDiagram: "Classi",
                  "stateDiagram-v2": "Stati",
                  erDiagram: "Entità e relazioni",
                  gantt: "Gantt",
                  mindmap: "Mappa mentale",
                }).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            )}
            {!fix && (
              <select
                aria-label="Contesto"
                value={scope}
                onChange={(e) => include(e.target.value)}
              >
                <option value="none">Solo prompt</option>
                {current !== undefined && (
                  <option value="diagram">Diagramma attuale</option>
                )}
                {original && <option value="selection">Selezione</option>}
                <option value="file">Documento intero</option>
              </select>
            )}
            <small>{context.length} caratteri di contesto</small>
          </div>
          {config.profile === "dgx" && (
            <small>
              Il testo viene inviato al DGX indicato.
              {!config.base.startsWith("https:") &&
                " HTTP non cifra testo o chiave. Usa una rete fidata o HTTPS."}
            </small>
          )}
          <textarea
            autoFocus
            aria-label="Prompt"
            value={prompt}
            maxLength={15900}
            placeholder={
              mermaid
                ? "Descrivi i nodi, le relazioni e il tipo di diagramma…"
                : "Che cosa vuoi scrivere?"
            }
            onChange={(e) => ask(e.target.value)}
          />
        </fieldset>
        <div className="bar">
          <span className="grow" role="status">
            {busy ||
              error ||
              (context.length > 100000
                ? "Contesto oltre 100.000 caratteri"
                : status ||
                  "Indirizzo e modello salvati in locale · Chiave solo in memoria")}
          </span>
          {!busy && mermaid && render.text === draft && render.error && (
            <button
              disabled={!config.model || !config.base || draft.length > 100000}
              onClick={() => request(true, true)}
            >
              Correggi bozza con IA
            </button>
          )}
          {busy ? (
            <button onClick={() => window.mark3.cancelLlm()}>Interrompi</button>
          ) : (
            <button
              className="primary"
              disabled={
                !config.base.trim() ||
                !config.model.trim() ||
                !prompt.trim() ||
                context.length > 100000
              }
              onClick={() => request(true)}
            >
              {draft ? "Rigenera" : "Genera"}
            </button>
          )}
        </div>
        <div className="canvas">
          <textarea
            aria-label="Proposta IA"
            value={draft}
            disabled={!!busy}
            onChange={(e) => edit(e.target.value)}
            placeholder="La proposta modificabile apparirà qui."
          />
          <Divider pane="ai" />
          {fix ? (
            <div className="ai-original">
              <strong>Originale</strong>
              <pre>{original}</pre>
            </div>
          ) : mermaid ? (
            <div className="drawing">
              {svg ? (
                <img src={svg} alt="Anteprima IA" />
              ) : render.text === draft && render.error ? (
                <pre role="alert">{render.error}</pre>
              ) : (
                "Anteprima Mermaid"
              )}
            </div>
          ) : (
            <section inert>
              <article
                dangerouslySetInnerHTML={{
                  __html: draft ? markup(draft) : "Anteprima Markdown",
                }}
              />
            </section>
          )}
        </div>
        <div className="bar">
          <small>Il documento resta invariato fino alla conferma.</small>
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
              ? "Usa nell’editor Mermaid"
              : fix
                ? "Applica correzione"
                : from !== to
                  ? "Sostituisci selezione"
                  : tab.mode === "read"
                    ? "Aggiungi in fondo"
                    : "Inserisci al cursore"}
          </button>
        </div>
      </div>
    </div>
  );
}
