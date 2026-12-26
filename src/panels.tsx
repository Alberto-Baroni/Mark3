import { X, ArrowUpFromLine } from "lucide-react";
import React, { useState, useEffect, useRef } from "react";
import type { DocumentTab } from "./editor";
import type { Entry, Publication } from "../desktop/links";
import { publish } from "./export";
import { FileHistory } from "./history";

type Props = {
  panel: string;
  entries: Entry[];
  tab?: DocumentTab;
  tabs: DocumentTab[];
  files: string[];
  showHistory: () => void;
  close: () => void;
  open: (id: string) => void;
  reset: (id?: string) => Promise<void>;
  theme: (css: string) => void;
};
function Graph({
  entries,
  active,
  open,
}: {
  entries: Entry[];
  active: string;
  open: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [local, set] = useState(false);
  useEffect(() => {
    let disposed = false,
      dispose = () => {};
    import("cytoscape").then(({ default: cy }) => {
      if (disposed || !ref.current) return;
      const near = entries.find((e) => e.id === active)?.links;
      const nodes = entries.filter(
        (e) =>
          !local ||
          e.id === active ||
          e.links.includes(active) ||
          near?.includes(e.id),
      );
      const graph = cy({
        container: ref.current,
        elements: [
          ...nodes.map((e) => ({
            data: { id: e.id, label: e.id },
            classes: e.broken.length ? "broken" : e.id === active ? "here" : "",
          })),
          ...nodes.flatMap((e) =>
            e.links
              .filter((t) => nodes.some((n) => n.id === t))
              .map((t) => ({ data: { source: e.id, target: t } })),
          ),
        ],
        style: [
          {
            selector: "node",
            style: {
              label: "data(label)",
              "font-size": 12,
              "background-color": "#3868bc",
            },
          },
          { selector: ".broken", style: { "background-color": "#ce572a" } },
          { selector: ".here", style: { "background-color": "#168263" } },
          {
            selector: "edge",
            style: {
              "curve-style": "bezier",
              "target-arrow-shape": "triangle",
              width: 1.6,
            },
          },
        ],
        layout: { name: "circle", padding: 60 },
      });
      graph.on("tap", "node", (e) => open(e.target.id()));
      dispose = () => {
        graph.destroy();
      };
    });
    return () => {
      disposed = true;
      dispose();
    };
  }, [local, entries, active]);
  return (
    <>
      <button aria-pressed={local} onClick={() => set(!local)}>
        {local ? "Mostra tutto" : "Solo vicini"}
      </button>{" "}
      Rosso · riferimenti interrotti
      <div className="graph" ref={ref} />
      {entries.map((e) => (
        <div key={e.id}>
          <button onClick={() => open(e.id)}>{e.id}</button>
          {!e.links.length &&
            !entries.some((x) => x.links.includes(e.id)) &&
            "Isolato "}
          {e.warning}
          {e.broken.join(", ")}
        </div>
      ))}
    </>
  );
}
export function Panel({
  panel,
  entries,
  tab,
  tabs,
  files,
  close,
  showHistory,
  open,
  reset,
  theme,
}: Props) {
  const [info, setInfo] = useState(""),
    [busy, wait] = useState(false),
    [value, set] = useState("");
  const active = tab?.id ?? "";
  const [ids, select] = useState<string[]>(tab ? [tab.id ?? tab.key] : []);
  const [o, options] = useState<Publication>({
    title: "Manuale",
    format: "pdf",
    numbers: false,
    cover: false,
    toc: false,
    footer: "Mark3",
    margin: 18,
    template: false,
  });
  async function run(fn: () => Promise<string | undefined>) {
    wait(true);
    setInfo("Operazione in corso…");
    try {
      setInfo((await fn()) ?? "Annullato");
    } catch (e) {
      setInfo(String(e));
    } finally {
      wait(false);
    }
  }
  async function change(action: string) {
    if (tabs.some((t) => t.dirty))
      throw Error("Salva le schede modificate prima di aggiornare i file.");
    if (!(await window.mark3.change(active, value, action))) return;
    await reset(action === "move" ? value : undefined);
    return "Operazione completata";
  }
  const git: Record<string, string> = {
    stage: "Prepara file attivo",
    status: "Stato",
    history: "Cronologia",
    diff: "Differenze",
    branches: "Branch",
    branch: "Nuovo branch",
    switch: "Cambia branch",
    commit: "Commit staging",
    pull: "Pull",
    push: "Push",
    clone: "Clona",
  };
  return (
    <div className="veil">
      <div className="panel" role="dialog" aria-modal="true" aria-label={panel}>
        <div className="bar">
          <h2>{panel}</h2>
          <button autoFocus disabled={busy} onClick={close}>
            <X />
            Chiudi
          </button>
        </div>
        <fieldset disabled={busy}>
          {panel === "Grafo" && (
            <Graph entries={entries} active={active} open={open} />
          )}
          {panel === "Storico file" && tab && <FileHistory doc={tab} />}
          {panel === "Git" && (
            <>
              <button className="primary" disabled={!tab} onClick={showHistory}>
                Storico file
              </button>{" "}
              <span>Blame e confronto tra revisioni</span>
              <p>
                Indica il nome del branch, il messaggio del commit o un URL
                HTTPS per la clonazione. Il commit include solo le modifiche già
                preparate in Git.
              </p>
              <input
                placeholder="Branch, messaggio o URL"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
              {Object.entries(git).map(([cmd, label]) => (
                <button
                  key={cmd}
                  onClick={() =>
                    run(async () => {
                      if (
                        ["pull", "switch", "branch"].includes(cmd) &&
                        tabs.some((t) => t.dirty)
                      )
                        throw Error("Salva prima le modifiche.");
                      const result = await window.mark3.git(
                        cmd,
                        cmd === "stage" ? active : value,
                      );
                      if (
                        ["pull", "switch", "branch"].includes(cmd) &&
                        result !== "Annullato"
                      )
                        await reset();
                      return result;
                    })
                  }
                >
                  {label}
                </button>
              ))}
            </>
          )}
          {panel === "Organizza" && (
            <>
              <p>
                {active || "Seleziona un documento"} · Indica un percorso
                relativo in una cartella esistente. Le schede salvate saranno
                chiuse.
              </p>
              <input
                placeholder="Guide/Nuovo titolo.md"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
              <button
                disabled={!active || !value}
                onClick={() => run(() => change("move"))}
              >
                Rinomina o sposta
              </button>
              <button
                disabled={!active}
                onClick={() => run(() => change("delete"))}
              >
                Elimina
              </button>
              <button onClick={() => run(() => change("undo"))}>
                Ripristina ultima operazione
              </button>
            </>
          )}
          {panel === "Scrittura" && (
            <>
              <p>
                I temi CSS locali si applicano all’interfaccia durante la
                sessione. Usa Esc per uscire dal pannello e Maiusc+Esc per
                rimuovere il CSS.
              </p>
              <button
                onClick={() =>
                  run(async () => {
                    const css = await window.mark3.css();
                    if (css) {
                      theme(css);
                      return "Anteprima applicata";
                    }
                  })
                }
              >
                Carica CSS
              </button>
              <button
                onClick={() => {
                  theme("");
                  setInfo("Tema ripristinato");
                }}
              >
                Ripristina tema
              </button>
            </>
          )}
          {panel === "Esporta" && (
            <>
              <div className="bar">
                <select
                  aria-label="Formato"
                  value={o.format}
                  onChange={(e) => options({ ...o, format: e.target.value })}
                >
                  {["pdf", "html", "docx", "tex", "epub", "md", "site"].map(
                    (v) => (
                      <option key={v} value={v}>
                        {v === "site" ? "Sito offline" : v.toUpperCase()}
                      </option>
                    ),
                  )}
                </select>
                <input
                  aria-label="Titolo"
                  value={o.title}
                  onChange={(e) => options({ ...o, title: e.target.value })}
                />
              </div>
              {o.format !== "md" &&
                (["cover", "toc", "numbers"] as const).map((k, i) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={o[k]}
                      onChange={() => options({ ...o, [k]: !o[k] })}
                    />
                    {["Copertina", "Indice", "Numerazione"][i]}
                  </label>
                ))}
              {o.format === "pdf" && (
                <div className="bar">
                  Margini (mm)
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={o.margin}
                    onChange={(e) => options({ ...o, margin: +e.target.value })}
                  />
                  Piè di pagina
                  <input
                    value={o.footer}
                    onChange={(e) => options({ ...o, footer: e.target.value })}
                  />
                </div>
              )}
              {o.format === "docx" && (
                <label>
                  <input
                    type="checkbox"
                    checked={o.template}
                    onChange={() => options({ ...o, template: !o.template })}
                  />
                  Scegli un modello Word
                </label>
              )}
              <p>
                Capitoli · {ids.length} selezionati. Include il testo corrente
                delle schede aperte.
              </p>
              <button onClick={() => select(files)}>Tutto il repository</button>
              <button onClick={() => select([])}>Deseleziona</button>
              <div className="chapters">
                {[
                  ...new Set([
                    ...ids,
                    ...files,
                    ...tabs.map((t) => t.id ?? t.key),
                  ]),
                ].map((id, i) => (
                  <div key={id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={ids.includes(id)}
                        onChange={() =>
                          select(
                            ids.includes(id)
                              ? ids.filter((x) => x !== id)
                              : [...ids, id],
                          )
                        }
                      />
                      {tabs.find((t) => t.key === id)?.name ?? id}
                    </label>
                    {i > 0 && i < ids.length && (
                      <button
                        title="Sposta sopra"
                        onClick={() => {
                          const next = [...ids];
                          next.splice(i, 1);
                          next.splice(i - 1, 0, id);
                          select(next);
                        }}
                      >
                        ↑
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                className="primary"
                disabled={!ids.length}
                onClick={() => run(() => publish(o, ids, files, tabs))}
              >
                <ArrowUpFromLine />
                Crea documento
              </button>
            </>
          )}
        </fieldset>
        {info && <pre role="status">{info}</pre>}
      </div>
    </div>
  );
}
