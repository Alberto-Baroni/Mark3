import { ui } from "./locale";
import { FolderOpen, GitBranch, RefreshCw } from "lucide-react";
import type { UpdateState } from "../desktop/updateService";

export function Updates({ state, install }: { state: UpdateState; install: () => void }) {
  const { current, status, release, folder, automatic, error, installed } = state;
  if (window.mark3.linux) return <section className="updates" aria-label={ui("Aggiornamenti")}>
    <h3>Mark3 {current}</h3>
    <p>{ui("Su Linux scarica la nuova versione da GitHub Releases e reinstalla il pacchetto .deb o estrai l’archivio in una nuova cartella.")}</p>
  </section>;
  const busy = ["checking", "downloading", "installing"].includes(status);
  const act = window.mark3.updates;
  return <section className="updates" aria-label={ui("Aggiornamenti")}>
    <h3>Mark3 {current}</h3>
    <p>{ui("Versione installata")}</p>
    <fieldset disabled={busy}>
      <legend>{ui("Origine degli aggiornamenti")}</legend>
      <div>
        <button aria-pressed={!folder} onClick={() => act("github")}><GitBranch />GitHub Releases</button>
        <button aria-pressed={!!folder} onClick={() => act("folder")}><FolderOpen />{ui("Scegli cartella…")}</button>
      </div>
      <strong>{folder || ui("Alberto-Baroni/Mark3 · Rilasci pubblici")}</strong>
      <p>{ui("Per Teams o OneDrive scegli la cartella sincronizzata in Esplora file. Puoi usare anche una cartella locale o di rete.")}</p>
      <label><input type="checkbox" checked={automatic} onChange={() => act("toggle")} />{ui("Verifica all’avvio")}</label>
    </fieldset>
    <div role="status">
      {error && <p role="alert">{error}</p>}
      {status === "checking" && ui("Verifica in corso…")}
      {status === "current" && ui("Mark3 è aggiornato.")}
      {release && <>
        <strong>Mark3 {release.version} {ui("disponibile ·")} {Math.ceil(release.size / 1048576)} MB</strong>
        <p>{release.notes.replace(/^#[^\n]*\n+/, "")}</p>
      </>}
      {status === "downloading" && <><progress max="100" value={state.percent} /> {state.percent}%</>}
      {status === "ready" && (installed ? ui("Installer verificato. Salva il lavoro prima del riavvio.") : ui("Installer verificato. Per aggiornare avvia la copia installata di Mark3."))}
      {status === "installing" && ui("Riavvio in corso…")}
    </div>
    <div>
      <button disabled={busy} onClick={() => act("check")}><RefreshCw />{ui("Verifica ora")}</button>
      {status === "available" && <button className="primary" onClick={() => act("download")}>{ui("Scarica aggiornamento")}</button>}
      {status === "ready" && installed && <button className="primary" onClick={install}>{ui("Installa e riavvia")}</button>}
    </div>
  </section>;
}
