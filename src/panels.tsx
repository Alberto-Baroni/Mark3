import { X, ArrowUpFromLine } from "lucide-react";
import React, { useState } from "react";
import { Graph } from "./graph";
import { Maintenance } from "./maintenance";
import { ModelSettings } from "./modelSettings";
import { ProofSettings, type ProofPreferences } from "./proof";
import type { DocumentTab } from "./editor";
import { publicationFormats, type Entry, type Publication } from "../desktop/links";
import { publish } from "./export";
import { FileHistory } from "./history";

type Props = {
  proofPreferences: ProofPreferences;
  appearance: React.ReactNode;
  startWithProof: boolean;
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
  hasCustomTheme: boolean;
};
export function Panel({
  proofPreferences,
  appearance,
  startWithProof,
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
  hasCustomTheme,
}: Props) {
  const [category, selectCategory] = useState(startWithProof ? "Correttore" : "Aspetto ed editor");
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
          {panel === "Impostazioni" && (
            <div className="preferences">
              <div role="group" aria-label="Sezioni impostazioni">
                {["Aspetto ed editor", "Correttore", "Assistente IA", "Ricerca vettoriale", "Archiviazione"].map((item) => (
                  <button
                    key={item}
                    aria-pressed={category === item}
                    onClick={() => {
                      selectCategory(item);
                      setInfo("");
                    }}
                  >
                    {item}
                  </button>
                ))}
              </div>
              {category === "Aspetto ed editor" && (
                <>
                  {appearance}
                  <h3>Tema CSS locale</h3>
                  <small>
                    {hasCustomTheme
                      ? "Tema personalizzato attivo. Ricarica il CSS se modifichi il file. Per rimuoverlo premi Maiusc+Esc."
                      : "Mark3 salva una copia del CSS e la applica anche ai prossimi avvii."}
                  </small>
                  <div>
                    <button
                      onClick={() =>
                        run(async () => {
                          const css = await window.mark3.css();
                          if (css) {
                            theme(css);
                            return "Tema applicato e salvato";
                          }
                        })
                      }
                    >
                      Carica CSS
                    </button>
                    <button
                      disabled={!hasCustomTheme}
                      onClick={() => {
                        theme("");
                        setInfo("Tema ripristinato");
                      }}
                    >
                      Ripristina tema
                    </button>
                  </div>
                </>
              )}
              {category === "Correttore" && (
                <ProofSettings tab={tab} prefs={proofPreferences} />
              )}
              {category === "Assistente IA" && <ModelSettings service="ai" />}
              {category === "Ricerca vettoriale" && <ModelSettings service="vectors" />}
              {category === "Archiviazione" && <Maintenance />}
            </div>
          )}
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
          {panel === "Esporta" && (
            <>
              <div className="bar">
                <select
                  aria-label="Formato"
                  value={o.format}
                  onChange={(e) => options({ ...o, format: e.target.value })}
                >
                  {publicationFormats.map(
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
              {o.format === "mobi" && (
                <p>Per esportare in MOBI serve Calibre (ebook-convert).</p>
              )}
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
