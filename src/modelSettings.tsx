import { useEffect, useRef, useState } from "react";
import type { Settings } from "../desktop/llm";

type Service = "ai" | "vectors";
type Profile = Settings["profile"];
const presets = {
  ollama: ["Ollama", "http://127.0.0.1:11434/v1"],
  studio: ["LM Studio", "http://127.0.0.1:1234/v1"],
  dgx: ["DGX Spark · rete privata", ""],
  local: ["Altro server locale", ""],
};
const keys = new Map<string, string>();

function profileFor(service: Service): Profile {
  const saved = localStorage.getItem(service + ".profile") as Profile;
  return Object.hasOwn(presets, saved) ? saved : "ollama";
}

export function aiSettings(profile = profileFor("ai")): Settings {
  const base = localStorage.getItem("ai.base." + profile) ?? presets[profile][1];
  return {
    profile, base,
    model: localStorage.getItem("ai.model." + profile) ?? "",
    key: keys.get("ai." + profile + "@" + base) ?? "",
  };
}

export function vectorSettings(profile = profileFor("vectors")): Settings {
  const original = aiSettings(profile);
  const base = localStorage.getItem("vectors.base." + profile) ?? original.base;
  return {
    profile, base,
    model: localStorage.getItem("vectors.model." + profile) ??
      (profile === "ollama" ? "qwen3-embedding:0.6b" : ""),
    key: keys.get("vectors." + profile + "@" + base) ??
      (original.base === base ? original.key : ""),
  };
}

export function chatModel(profile: Profile) {
  return localStorage.getItem("vectors.chat." + profile) ?? aiSettings(profile).model;
}

export function ModelSettings({ service }: { service: Service }) {
  const vectors = service === "vectors";
  const load = vectors ? vectorSettings : aiSettings;
  const [config, update] = useState(() => load());
  const [chat, setChat] = useState(() => chatModel(config.profile));
  const [models, list] = useState<string[]>([]);
  const [status, info] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const pending = useRef(false);
  useEffect(() => () => {
    if (pending.current) {
      pending.current = false;
      window.mark3.cancelLlm();
    }
  }, []);

  function change(next: Settings) {
    update(next);
    info("");
    fail("");
    localStorage.setItem(service + ".profile", next.profile);
    if (!/[@?#]/.test(next.base))
      localStorage.setItem(service + ".base." + next.profile, next.base);
    localStorage.setItem(service + ".model." + next.profile, next.model);
    keys.set(service + "." + next.profile + "@" + next.base, next.key);
  }
  function changeChat(value: string) {
    setChat(value);
    localStorage.setItem("vectors.chat." + config.profile, value);
  }
  async function fetchModels() {
    if (pending.current) return;
    pending.current = true;
    wait(true);
    fail("");
    info("");
    list([]);
    try {
      const result = await window.mark3.llm(config);
      if (!pending.current) return;
      if (result.error) return fail(result.error);
      const ids = result.models ?? [];
      list(ids);
      const embedding = (id: string) => /embed|bge-|e5-/i.test(id);
      const completion = ids.find((id) => !embedding(id) && !/rerank|[:-]cloud$/i.test(id));
      const model = vectors ? ids.find(embedding) : completion;
      if (model && (!config.model || (vectors && !ids.includes(config.model))))
        change({ ...config, model });
      if (vectors && !chat && completion) changeChat(completion);
      info(ids.length + " modelli disponibili");
    } catch {
      fail("Errore di comunicazione con il server.");
    } finally {
      pending.current = false;
      wait(false);
    }
  }

  return (
    <div className="model-settings">
      <h3>{vectors ? "Ricerca vettoriale" : "Assistente IA"}</h3>
      <small>
        {vectors
          ? "Il modello di embedding indicizza i documenti e cerca i passaggi. La chat è facoltativa."
          : "Il modello genera testo, correzioni e diagrammi Mermaid."}
      </small>
      <fieldset disabled={busy}>
        <label>
          Server
          <select aria-label={vectors ? "Server embedding" : "Server IA"}
            value={config.profile} onChange={(e) => {
              const profile = e.target.value as Profile;
              list([]);
              change(load(profile));
              if (vectors) setChat(chatModel(profile));
            }}>
            {Object.entries(presets).map(([id, [label]]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          URL base API
          <input aria-label={vectors ? "URL embedding" : "URL base API"}
            value={config.base} placeholder="http://192.168.1.50:8000/v1"
            onChange={(e) => {
              list([]);
              if (vectors) changeChat("");
              change({ ...config, base: e.target.value, key: "", model: "" });
            }} />
        </label>
        <label>
          Chiave API facoltativa
          <input type="password" autoComplete="off"
            aria-label={vectors ? "Chiave embedding" : "Chiave API"}
            value={config.key} placeholder="Solo per questa sessione"
            onChange={(e) => change({ ...config, key: e.target.value })} />
        </label>
        <button disabled={!config.base.trim()} onClick={fetchModels}>Carica modelli</button>
        <label>
          {vectors ? "Modello embedding" : "Modello"}
          <input aria-label={vectors ? "Modello embedding" : "Modello"}
            value={config.model} placeholder="ID modello"
            list={vectors ? "available-embeddings" : undefined}
            onChange={(e) => change({ ...config, model: e.target.value })} />
        </label>
        {vectors ? (
          <label>
            Modello chat
            <input aria-label="Modello chat" list="available-embeddings"
              placeholder="Facoltativo" value={chat}
              onChange={(e) => changeChat(e.target.value)} />
            <datalist id="available-embeddings">
              {models.map((m) => <option key={m} value={m} />)}
            </datalist>
          </label>
        ) : models.length > 0 && (
          <label>
            Modelli disponibili
            <select aria-label="Modelli disponibili" value=""
              onChange={(e) => change({ ...config, model: e.target.value })}>
              <option disabled value="">Scegli modello</option>
              {models.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        )}
      </fieldset>
      {config.profile === "dgx" && !config.base.startsWith("https:") && (
        <p>HTTP non cifra testo o chiave. Usa una rete fidata o HTTPS.</p>
      )}
      <small>Indirizzo e modelli si salvano in locale. La chiave resta solo in memoria.</small>
      <div role="status">{busy ? "Connessione…" : status}</div>
      {busy && <button onClick={() => window.mark3.cancelLlm()}>Interrompi</button>}
      {error && <div role="alert">{error}</div>}
    </div>
  );
}
