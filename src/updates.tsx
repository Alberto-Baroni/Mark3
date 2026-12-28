import { FolderOpen, GitBranch, RefreshCw } from "lucide-react";
import type { UpdateState } from "../desktop/updateService";

export function Updates({ state, install }: { state: UpdateState; install: () => void }) {
  const { current, status, release, folder, automatic, error, installed } = state;
  const busy = ["checking", "downloading", "installing"].includes(status);
  const act = window.mark3.updates;
  return <section className="updates" aria-label="Aggiornamenti">
    <h3>Mark3 {current}</h3>
    <p>Versione installata</p>
    <fieldset disabled={busy}>
      <legend>Origine degli aggiornamenti</legend>
      <div>
        <button aria-pressed={!folder} onClick={() => act("github")}><GitBranch />GitHub Releases</button>
        <button aria-pressed={!!folder} onClick={() => act("folder")}><FolderOpen />Scegli cartella…</button>
      </div>
      <strong>{folder || "Alberto-Baroni/Mark3 · Rilasci pubblici"}</strong>
      <p>Per Teams o OneDrive scegli la cartella sincronizzata in Esplora file. Puoi usare anche una cartella locale o di rete.</p>
      <label><input type="checkbox" checked={automatic} onChange={() => act("toggle")} />Verifica all’avvio</label>
    </fieldset>
    <div role="status">
      {error && <p role="alert">{error}</p>}
      {status === "checking" && "Verifica in corso…"}
      {status === "current" && "Mark3 è aggiornato."}
      {release && <>
        <strong>Mark3 {release.version} disponibile · {Math.ceil(release.size / 1048576)} MB</strong>
        <p>{release.notes.replace(/^#[^\n]*\n+/, "")}</p>
      </>}
      {status === "downloading" && <><progress max="100" value={state.percent} /> {state.percent}%</>}
      {status === "ready" && (installed ? "Installer verificato. Salva il lavoro prima del riavvio." : "Installer verificato. Per aggiornare avvia la copia installata di Mark3.")}
      {status === "installing" && "Riavvio in corso…"}
    </div>
    <div>
      <button disabled={busy} onClick={() => act("check")}><RefreshCw />Verifica ora</button>
      {status === "available" && <button className="primary" onClick={() => act("download")}>Scarica aggiornamento</button>}
      {status === "ready" && installed && <button className="primary" onClick={install}>Installa e riavvia</button>}
    </div>
  </section>;
}
