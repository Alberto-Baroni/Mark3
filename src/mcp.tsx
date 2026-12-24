import { useState } from "react";
import type { McpStatus, Command } from "../desktop/mcp";
import type { DocumentTab } from "./editor";
import type { Entry } from "../desktop/links";
import type { Library } from "../desktop/repository";

export function McpPanel({
  status,
  set,
  close,
  library,
}: {
  status?: McpStatus;
  set: (s?: McpStatus) => void;
  close: () => void;
  library?: Library;
}) {
  const [write, allow] = useState(false),
    [note, notice] = useState(""),
    [busy, wait] = useState(false);
  async function control(action: string) {
    wait(true);
    try {
      const next = await window.mark3.mcpControl(action, write);
      set(next);
      notice(
        action.startsWith("copy")
          ? "Configurazione copiata con il token di sessione. Conservala in un file privato."
          : "",
      );
    } catch (e) {
      notice(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="veil">
      <div
        className="panel mcp"
        role="dialog"
        aria-modal="true"
        aria-label="Server MCP"
      >
        <div className="bar">
          <h2>Server MCP</h2>
          <button autoFocus onClick={close}>
            Chiudi
          </button>
        </div>
        <p>
          {library
            ? "Accesso locale · " + library.name
            : "Apri un repository o un file per avviare il server."}
        </p>
        <p>
          Un agente con il token può leggere i documenti della libreria, incluse
          le modifiche non salvate, e aprire schede. Usa solo agenti fidati. Un
          agente cloud potrebbe inviare i contenuti al proprio servizio.
        </p>
        <fieldset disabled={busy}>
          {status ? (
            <>
              <strong>
                {status.write ? "Lettura e scrittura" : "Sola lettura"} ·
                Streamable HTTP
              </strong>
              <pre>{status.url}</pre>
              <button onClick={() => control("copy-codex")}>
                Copia per Codex
              </button>
              <button onClick={() => control("copy-json")}>Copia JSON</button>
              <button onClick={() => control("stop")}>Arresta MCP</button>
            </>
          ) : (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={write}
                  onChange={(e) => allow(e.target.checked)}
                />{" "}
                Consenti modifiche, salvataggio e creazione di file Markdown
              </label>
              <button
                disabled={!library}
                className="primary"
                onClick={() => control("start")}
              >
                Avvia MCP
              </button>
            </>
          )}
        </fieldset>
        <p role="status">{note}</p>
        <small>
          Chiudendo il pannello il server resta attivo. Cambiando libreria o
          chiudendo Mark3 la sessione termina. A ogni avvio cambia la
          configurazione.
        </small>
      </div>
    </div>
  );
}
function summary(t: DocumentTab) {
  const { from, to } = t.view.state.selection.main;
  return {
    id: t.id,
    dirty: t.dirty,
    revision: t.revision,
    length: t.text.length,
    mode: t.mode,
    selection: { from, to },
  };
}
export async function execute(
  cmd: Command,
  lib: Library,
  tabs: DocumentTab[],
  active: DocumentTab | undefined,
  entries: Entry[],
  open: (id: string, mode?: Command["mode"]) => Promise<DocumentTab>,
  save: (t: DocumentTab) => Promise<boolean>,
) {
  const { id, tool, offset = 0 } = cmd;
  const visible = tabs.filter(
    (t) => t.id && lib.files.includes(t.id) && !t.disposed,
  );
  if (tool === "mark3_status")
    return {
      library: lib.name,
      documents: lib.files.length,
      active: active && visible.includes(active) ? active.id : null,
      tabs: visible.map(summary),
    };
  if (tool === "mark3_list") {
    const ids = cmd.query
      ? (await window.mark3.search(cmd.query)).filter((v) =>
          lib.files.includes(v),
        )
      : lib.files;
    return {
      total: ids.length,
      ids: ids.slice(offset, offset + (cmd.limit ?? 100)),
    };
  }
  if (!id || !lib.files.includes(id))
    throw Error("Documento fuori dalla libreria attiva");
  if (tool === "mark3_open") return summary(await open(id, cmd.mode));
  if (tool === "mark3_links") {
    const entry = entries.find((e) => e.id === id);
    if (!entry) throw Error("Indice non ancora disponibile");
    return {
      id,
      headings: entry.headings,
      outgoing: entry.links,
      broken: entry.broken,
      incoming: entries.filter((e) => e.links.includes(id)).map((e) => e.id),
    };
  }
  const tab = visible.find((t) => t.id === id);
  if (tool === "mark3_read") {
    const text =
      tab?.text ??
      (await window.mark3.source(id))
        .replace(/^\uFEFF/, "")
        .replace(/\r\n?/g, "\n");
    if (offset > text.length) throw Error("Posizione oltre la fine del testo");
    const end = Math.min(text.length, offset + (cmd.limit ?? 50000));
    return {
      ...(tab ? summary(tab) : { id, length: text.length }),
      offset,
      text: text.slice(offset, end),
      nextOffset: end < text.length ? end : null,
    };
  }
  if (!tab) throw Error("Apri prima il documento con mark3_open");
  if (cmd.revision !== tab.revision)
    throw Error("Revisione superata. Rileggi la scheda prima di continuare.");
  if (tool === "mark3_edit") {
    const { from, to, text } = cmd;
    if (
      from === undefined ||
      to === undefined ||
      text === undefined ||
      from < 0 ||
      from > to ||
      to > tab.text.length ||
      [from, to].some((n) => /[\uDC00-\uDFFF]/.test(tab.text[n] || ""))
    )
      throw Error("Intervallo non valido");
    const insert = text.replace(/\r\n?/g, "\n");
    if (
      new TextEncoder().encode(
        tab.text.slice(0, from) + insert + tab.text.slice(to),
      ).length >
      10 * 1024 * 1024
    )
      throw Error("Documento oltre 10 MiB");
    tab.view.dispatch({
      changes: { from, to, insert },
      userEvent: "input.mcp",
    });
    return summary(tab);
  }
  if (tool === "mark3_save") {
    if (tab.dirty && !(await save(tab))) throw Error("Salvataggio annullato");
    return summary(tab);
  }
  throw Error("Operazione sconosciuta");
}
