import { ui } from "./locale";
import { useState } from "react";
import { Text } from "@codemirror/state";
import { formulaItems, formulaMarkdown } from "./formula";
import { typeset } from "./render";
import { indexDocuments } from "./graph";
import { checkSpelling } from "./proof";
import { aiSettings, vectorSettings } from "./modelSettings";
import type { useReading } from "./reading";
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
          ? ui("Configurazione copiata con il token di sessione. Conservala in un file privato.")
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
        aria-label={ui("Server MCP")}
      >
        <div className="bar">
          <h2>{ui("Server MCP")}</h2>
          <button autoFocus onClick={close}>
            {ui("Chiudi")}
          </button>
        </div>
        <p>
          {library
            ? ui("Accesso locale · ") + library.name
            : ui("Apri un repository o un file per avviare il server.")}
        </p>
        <p>
          {ui("Un agente con il token può leggere i documenti della libreria, incluse le modifiche non salvate, e aprire schede. Usa solo agenti fidati. Un agente cloud potrebbe inviare i contenuti al proprio servizio.")}
        </p>
        <fieldset disabled={busy}>
          {status ? (
            <>
              <strong>
                {status.write ? ui("Lettura e scrittura") : ui("Sola lettura")} ·
                Streamable HTTP
              </strong>
              <pre>{status.url}</pre>
              <button onClick={() => control("copy-codex")}>
                {ui("Copia per Codex")}
              </button>
              <button onClick={() => control("copy-json")}>{ui("Copia JSON")}</button>
              <button onClick={() => control("stop")}>{ui("Arresta MCP")}</button>
            </>
          ) : (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={write}
                  onChange={(e) => allow(e.target.checked)}
                />{" "}
                {ui("Consenti modifiche ai file Markdown, salvataggio, creazione e modifica delle preferenze di lettura")}
              </label>
              <button
                disabled={!library}
                className="primary"
                onClick={() => control("start")}
              >
                {ui("Avvia MCP")}
              </button>
            </>
          )}
        </fieldset>
        <p role="status">{note}</p>
        <small>
          {ui("Chiudendo il pannello il server resta attivo. Cambiando libreria o chiudendo Mark3 la sessione termina. A ogni avvio cambia la configurazione.")}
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
  reading: ReturnType<typeof useReading>,
  theme: { dark: boolean; custom: boolean },
) {
  const { id, tool, offset = 0 } = cmd;
  const widths = ["standard", "wide", "full"];
  const preferences = (settings: typeof reading.settings) => ({
    ...settings, width: widths[settings.width],
  });
  function page<T>(items: T[]) {
    const end = offset + (cmd.limit ?? 50);
    return { total: items.length, items: items.slice(offset, end), nextOffset: end < items.length ? end : null };
  }
  const visible = tabs.filter(
    (t) => t.id && lib.files.includes(t.id) && !t.disposed,
  );
  if (tool === "mark3_status")
    return {
      library: lib.name,
      documents: lib.files.length,
      active: active && visible.includes(active) ? active.id : null,
      tabs: visible.map(summary),
      reading: preferences(reading.settings),
      theme,
      profiles: { ai: aiSettings().profile, vectors: vectorSettings().profile },
    };
  if (tool === "mark3_reading") {
    const { width, zoom, font } = cmd;
    if (!width && zoom === undefined && font === undefined)
      throw Error(ui("Indica almeno una preferenza di lettura"));
    return preferences(reading.update({
      ...(width && { width: widths.indexOf(width) }),
      ...(zoom && { zoom }), ...(font && { font }),
    }));
  }
  if (tool === "mark3_recent") {
    const files = new Set(lib.files);
    const recent = await window.mark3.recents();
    return { ids: recent.flatMap(r => r.single && r.id && files.has(r.id) ? [r.id] : []) };
  }
  if (tool === "mark3_vector_status") {
    const result = await window.mark3.vectors({ action: "status", settings: vectorSettings() });
    if ("error" in result) throw Error(ui("Indice vettoriale non disponibile"));
    const { files, chunks, dimensions } = result;
    return { files, chunks, dimensions };
  }
  if (tool === "mark3_graph") {
    if (!entries.length && lib.files.length) throw Error(ui("Indice non ancora disponibile"));
    const term = cmd.query?.trim().toLowerCase() ?? "";
    const nodes = Array.from(indexDocuments(entries).values(), doc => ({
      id: doc.id, incoming: doc.incoming.size, outgoing: doc.outgoing.size,
      broken: doc.broken.length, isolated: !doc.incoming.size && !doc.outgoing.size,
    }));
    return page(nodes.filter(n => n.id.toLowerCase().includes(term) &&
      (!cmd.filter || n[cmd.filter])));
  }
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
    throw Error(ui("Documento fuori dalla libreria attiva"));
  if (tool === "mark3_open") return summary(await open(id, cmd.mode));
  if (tool === "mark3_links") {
    const entry = entries.find((e) => e.id === id);
    if (!entry) throw Error(ui("Indice non ancora disponibile"));
    return {
      id,
      headings: entry.headings,
      outgoing: entry.links,
      broken: entry.broken,
      incoming: entries.filter((e) => e.links.includes(id)).map((e) => e.id),
    };
  }
  const tab = visible.find((t) => t.id === id);
  if (tool === "mark3_read" || tool === "mark3_formulas" || tool === "mark3_spell") {
    const text =
      tab?.text ??
      (await window.mark3.source(id))
        .replace(/^\uFEFF/, "")
        .replace(/\r\n?/g, "\n");
    const snapshot = tab ? summary(tab) : { id, length: text.length };
    if (tool === "mark3_formulas")
      return { ...snapshot, ...page(formulaItems(tab?.view.state.doc ?? Text.of(text.split("\n")))) };
    if (tool === "mark3_spell") {
      const { issues, languages, ignoreCaps } = await checkSpelling(id, text);
      return { ...snapshot, languages, ignoreCaps, ...page(issues) };
    }
    if (offset > text.length) throw Error(ui("Posizione oltre la fine del testo"));
    const end = Math.min(text.length, offset + (cmd.limit ?? 50000));
    return {
      ...snapshot,
      offset,
      text: text.slice(offset, end),
      nextOffset: end < text.length ? end : null,
    };
  }
  if (!tab) throw Error(ui("Apri prima il documento con mark3_open"));
  if (cmd.revision !== tab.revision)
    throw Error(ui("Revisione superata. Rileggi la scheda prima di continuare."));
  if (tool === "mark3_edit" || tool === "mark3_formula") {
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
      throw Error(ui("Intervallo non valido"));
    let insert = text.replace(/\r\n?/g, "\n");
    if (tool === "mark3_formula") {
      const display = !!cmd.display;
      if (insert.includes("$") || (!display && insert.includes("\n")))
        throw Error(ui("Formula senza delimitatori, su una sola riga se in linea"));
      const node = document.createElement("span");
      node.dataset.display = String(display);
      node.textContent = insert;
      await typeset(node);
      if (tab.disposed || cmd.revision !== tab.revision)
        throw Error(ui("Revisione superata. Rileggi la scheda prima di continuare."));
      insert = formulaMarkdown(tab.text, from, to, insert, display);
    }
    if (
      new TextEncoder().encode(
        tab.text.slice(0, from) + insert + tab.text.slice(to),
      ).length >
      10 * 1024 * 1024
    )
      throw Error(ui("Documento oltre 10 MiB"));
    tab.view.dispatch({
      changes: { from, to, insert },
      userEvent: "input.mcp",
    });
    return summary(tab);
  }
  if (tool === "mark3_save") {
    if (tab.dirty && !(await save(tab))) throw Error(ui("Salvataggio annullato"));
    return summary(tab);
  }
  throw Error(ui("Operazione sconosciuta"));
}
