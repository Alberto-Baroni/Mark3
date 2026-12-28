import { useEffect, useState } from "react";
import type { Policy, Report } from "../desktop/maintenance";
import type { MaintenanceRequest } from "../desktop/vectorService";
import { vectorSettings } from "./modelSettings";
import "./maintenance.css";

function format(bytes: number) {
  if (bytes < 1000) return bytes + " B";
  const mb = bytes >= 1e6;
  return (bytes / (mb ? 1e6 : 1000)).toLocaleString("it-IT", {
    maximumFractionDigits: 2,
  }) + (mb ? " MB" : " KB");
}

export function Maintenance() {
  const [report, show] = useState<Report>();
  const [policy, edit] = useState<Policy>();
  const [busy, wait] = useState(false);
  const [message, notify] = useState("");
  const [pending, confirmRemoval] = useState("");
  async function run(operation: MaintenanceRequest["operation"]) {
    wait(true);
    notify("Operazione in corso…");
    try {
      const { profile, base, model } = vectorSettings();
      const result = await window.mark3.maintenance({
        operation,
        settings: base.trim() && model.trim() ? { profile, base, model } : undefined,
      });
      show(result);
      confirmRemoval("");
      edit(result.policy);
      notify(operation.action === "status" || operation.action === "list" ? "" :
        operation.action === "delete" ? "Indice eliminato. Puoi compattare il database per recuperare lo spazio su disco." :
        (operation.action === "save" ? "Preferenze salvate. " : "") +
        "Indici rimossi: " + result.removed + " · Spazio recuperato: " +
        format(result.recovered) + (result.warning ? " · " + result.warning : ""));
    } catch (error) {
      notify(String(error));
    } finally {
      wait(false);
    }
  }
  useEffect(() => { void run({ action: "status" }); }, []);
  const dirty = JSON.stringify(policy) !== JSON.stringify(report?.policy);
  return (
    <section className="maintenance">
      <h3>Archiviazione e manutenzione</h3>
      {report?.entries ? (
        <fieldset disabled={busy} className="index-manager">
          <div className="bar">
            <h4>Gestisci indici ({report.indexes})</h4>
            <button onClick={() => { show({ ...report, entries: undefined }); notify(""); confirmRemoval(""); }}>
              Torna alla manutenzione
            </button>
          </div>
          {!report.entries.length ? <p>Nessun indice salvato.</p> : <>
            <p>Spazio stimato per dati e vettori, escluse le strutture interne di SQLite.
              Gli indici più grandi sono in cima.</p>
            {report.entries.some(item => !item.repository) && <p>
              Per gli indici precedenti, riapri il repository e seleziona il modello in Ricerca vettoriale
              per identificarli. In assenza di uno storico, la data indica la prima rilevazione.
            </p>}
            <div className="index-list">
              {report.entries.map(item => (
                <div key={item.scope} className="index-entry">
                  <div className="bar">
                    <strong>{item.repository || "Repository non identificato"}</strong>
                    <strong>{format(item.bytes)}</strong>
                  </div>
                  <div>{item.model || "Modello non identificato"} {item.profile && " · " + item.profile}
                    {" · "}<code title={item.scope}>{item.scope.slice(0, 10)}</code>
                    {item.active && <strong> · Attivo</strong>}
                  </div>
                  <div className="bar">
                    <small>Ultimo utilizzo · {new Date(item.used).toLocaleString("it-IT")}
                      <br />Documenti {item.files} · Frammenti {item.chunks}</small>
                    {pending !== item.scope && <button onClick={() => confirmRemoval(item.scope)}>Elimina</button>}
                  </div>
                  {pending === item.scope && <div className="index-confirm">
                    <p>Eliminare questo indice{item.active ? " attivo" : ""}? I documenti restano intatti.
                      Per cercare di nuovo dovrai rigenerare gli embedding.</p>
                    <button onClick={() => confirmRemoval("")}>Annulla</button>
                    <button onClick={() => void run({ action: "delete", scope: item.scope })}>Conferma eliminazione</button>
                  </div>}
                </div>
              ))}
            </div>
          </>}
        </fieldset>
      ) : report && policy && <>
        <div className="bar">
          <strong>Database vettoriale</strong>
          <span>{format(report.bytes)} / {report.policy.mb} MB</span>
        </div>
        <progress aria-label="Spazio occupato" value={report.bytes} max={report.policy.mb * 1e6} />
        <small>{format(report.free)} riutilizzabili · Tutti i repository e i modelli</small>
        <div className="storage-counts">
          <span><b>{report.indexes}</b>Indici</span>
          <span><b>{report.files}</b>Documenti indicizzati</span>
          <span><b>{report.chunks}</b>Frammenti</span>
        </div>
        {report.over && <p role="alert">Limite superato. {report.protectedIndex
          ? "L’indice attivo resta protetto. Puoi aumentare il limite o rimuoverlo da Ricerca vettoriale."
          : "Esegui la pulizia o aumenta il limite."}</p>}
        <form onSubmit={(event) => {
          event.preventDefault();
          void run({ action: "save", policy });
        }}>
          <fieldset disabled={busy}>
            <label><input type="checkbox" checked={policy.enabled}
              onChange={e => edit({ ...policy, enabled: e.target.checked })} />
              Pulizia automatica</label>
            <div>
              <label>Giorni di inattività
                <input type="number" min="1" max="3650" required value={policy.days || ""}
                  onChange={e => edit({ ...policy, days: Number(e.target.value) })} />
              </label>
              <label>Limite (MB)
                <input type="number" min="1" max="100000" required value={policy.mb || ""}
                  onChange={e => edit({ ...policy, mb: Number(e.target.value) })} />
              </label>
            </div>
            <p>La pulizia rimuove gli indici scaduti, poi quelli usati meno di recente fino a rientrare nel limite.
              {report.protectedIndex ? " L’indice attivo è protetto." : " Nessun indice attivo."}
              {" "}I documenti restano intatti. Gli indici rimossi andranno rigenerati.</p>
            <p>Se attiva, la pulizia si esegue al salvataggio delle preferenze e dopo le operazioni vettoriali.
              La compattazione restituisce al disco lo spazio libero.</p>
            <button type="submit" className="primary" disabled={!dirty}>Salva preferenze</button>
            <button type="button" disabled={dirty} onClick={() => void run({ action: "list" })}>Gestisci indici</button>
            <button type="button" disabled={dirty} onClick={() => void run({ action: "clean" })}>Pulisci ora</button>
            <button type="button" disabled={dirty} onClick={() => void run({ action: "compact" })}>Compatta database</button>
          </fieldset>
        </form>
      </>}
      <div role="status">{message}</div>
      {!busy && !report && <button onClick={() => void run({ action: "status" })}>Riprova</button>}
    </section>
  );
}
