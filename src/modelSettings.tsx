import { ui } from "./locale";
import { useEffect, useRef, useState } from "react";
import type { Settings } from "../desktop/llm";
import { cloudProvider, cloudProviders } from "../desktop/providers";

type Service = "ai" | "vectors";
type Profile = Settings["profile"];
const presets = {
  ollama: ["Ollama", "http://127.0.0.1:11434/v1"],
  studio: ["LM Studio", "http://127.0.0.1:1234/v1"],
  dgx: ["Custom OpenAI API", ""],
  local: [ui("Altro server locale"), ""],
  openai: [cloudProviders.openai.name, cloudProviders.openai.base],
  anthropic: [cloudProviders.anthropic.name, cloudProviders.anthropic.base],
};
const keys = new Map<string, string>();

function profileFor(service: Service): Profile {
  const saved = localStorage.getItem(service + ".profile") as Profile;
  if (service === "vectors" && cloudProvider(saved)) return "ollama";
  return Object.hasOwn(presets, saved) ? saved : "ollama";
}

export function aiSettings(profile = profileFor("ai")): Settings {
  const provider = cloudProvider(profile);
  const base = provider?.base ?? localStorage.getItem("ai.base." + profile) ?? presets[profile][1];
  return {
    profile, base, service: "ai",
    model: localStorage.getItem("ai.model." + profile) ?? provider?.model ?? "",
    key: keys.get("ai." + profile + "@" + base) ?? "",
  };
}

export function vectorSettings(profile = profileFor("vectors")): Settings {
  const original = aiSettings(profile);
  const base = localStorage.getItem("vectors.base." + profile) ?? original.base;
  return {
    profile, base, service: "vectors",
    model: localStorage.getItem("vectors.model." + profile) ??
      (profile === "ollama" ? "qwen3-embedding:0.6b" : ""),
    key: keys.get("vectors." + profile + "@" + base) ?? "",
  };
}

export function chatModel(profile: Profile) {
  return localStorage.getItem("vectors.chat." + profile) ?? aiSettings(profile).model;
}

export function useSavedKey({ service, profile, base }: Settings) {
  const [stored, setStored] = useState("");
  const [revision, refresh] = useState(0);
  const id = JSON.stringify([service, profile, base]);
  useEffect(() => {
    let active = true;
    if (base.trim()) {
      window.mark3.llmKey({ service, profile, base, key: "", model: "" }, "status")
        .then(result => { if (active) setStored(result.saved ? id : ""); })
        .catch(() => { if (active) setStored(""); });
    }
    return () => { active = false; };
  }, [service, profile, base, id, revision]);
  return { saved: stored === id, reload: () => refresh(n => n + 1) };
}

export function ModelSettings({ service }: { service: Service }) {
  const vectors = service === "vectors";
  const load = vectors ? vectorSettings : aiSettings;
  const [config, update] = useState(() => load());
  const provider = cloudProvider(config.profile);
  const { saved, reload } = useSavedKey(config);
  const [saving, setSaving] = useState(false);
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
    const id = service + "." + next.profile + "@" + next.base;
    if (next.key) keys.set(id, next.key);
    else keys.delete(id);
  }
  async function manage(action: "save" | "remove") {
    setSaving(true);
    fail("");
    info("");
    try {
      const result = await window.mark3.llmKey(config, action);
      if (result.error) return fail(result.error);
      change({ ...config, key: "" });
      reload();
      info(result.saved ? ui("Chiave salvata con cifratura.") : ui("Chiave rimossa."));
    } catch {
      fail(ui("Operazione sulla chiave non riuscita."));
    } finally {
      setSaving(false);
    }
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
      info(ids.length + ui(" modelli disponibili"));
    } catch {
      fail(ui("Errore di comunicazione con il server."));
    } finally {
      pending.current = false;
      wait(false);
    }
  }

  return (
    <div className="model-settings">
      <h3>{vectors ? ui("Ricerca vettoriale") : ui("Assistente IA")}</h3>
      <small>
        {vectors
          ? ui("Il modello di embedding indicizza i documenti e cerca i passaggi. La chat è facoltativa.")
          : ui("Il modello genera testo, correzioni e diagrammi Mermaid.")}
      </small>
      <fieldset disabled={busy || saving}>
        <label>
          Server
          <select aria-label={vectors ? ui("Server embedding") : ui("Server IA")}
            value={config.profile} onChange={(e) => {
              const profile = e.target.value as Profile;
              list([]);
              change(load(profile));
              if (vectors) setChat(chatModel(profile));
            }}>
            {Object.entries(presets).filter(([id]) => !vectors || !cloudProvider(id)).map(([id, [label]]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        {provider && <small>{ui("Prompt e contesto vengono inviati a")} {provider.name}{ui(". Possono essere applicati costi API.")}</small>}
        <label>
          {ui("URL base API")}
          <input aria-label={vectors ? ui("URL embedding") : ui("URL base API")}
            readOnly={!!provider}
            value={config.base} placeholder="http://192.168.1.50:8000/v1"
            onChange={(e) => {
              list([]);
              if (vectors) changeChat("");
              change({ ...config, base: e.target.value, key: "", model: "" });
            }} />
        </label>
        <label>
          {provider ? ui("Chiave API obbligatoria") : ui("Chiave API facoltativa")}
          <input type="password" autoComplete="off"
            aria-label={vectors ? ui("Chiave embedding") : ui("Chiave API")}
            value={config.key} placeholder={saved ? ui("Chiave salvata · inserisci per sostituire") : ui("Inserisci chiave API")}
            onChange={(e) => change({ ...config, key: e.target.value })} />
        </label>
        <div>
          <button disabled={!config.base.trim() || !config.key.trim()} onClick={() => manage("save")}>
            {saved ? ui("Sostituisci chiave") : ui("Salva chiave")}
          </button>
          {saved && <button onClick={() => manage("remove")}>{ui("Rimuovi chiave")}</button>}
        </div>
        <button disabled={!config.base.trim() || (!!provider && !config.key.trim() && !saved)} onClick={fetchModels}>{ui("Carica modelli")}</button>
        <label>
          {vectors ? ui("Modello embedding") : ui("Modello")}
          <input aria-label={vectors ? ui("Modello embedding") : ui("Modello")}
            value={config.model} placeholder={ui("ID modello")}
            list={vectors ? "available-embeddings" : undefined}
            onChange={(e) => change({ ...config, model: e.target.value })} />
        </label>
        {vectors ? (
          <label>
            {ui("Modello chat")}
            <input aria-label={ui("Modello chat")} list="available-embeddings"
              placeholder={ui("Facoltativo")} value={chat}
              onChange={(e) => changeChat(e.target.value)} />
            <datalist id="available-embeddings">
              {models.map((m) => <option key={m} value={m} />)}
            </datalist>
          </label>
        ) : models.length > 0 && (
          <label>
            {ui("Modelli disponibili")}
            <select aria-label={ui("Modelli disponibili")} value=""
              onChange={(e) => change({ ...config, model: e.target.value })}>
              <option disabled value="">{ui("Scegli modello")}</option>
              {models.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        )}
      </fieldset>
      {config.profile === "dgx" && !config.base.startsWith("https:") && (
        <p>{ui("HTTP non cifra testo o chiave. Usa una rete fidata o HTTPS.")}</p>
      )}
      <small>{ui("Salva la chiave per riutilizzarla su questo PC con questo servizio e URL. Senza salvataggio, la nuova chiave vale solo per questa sessione.")}</small>
      <div role="status">{busy ? ui("Connessione…") : status}</div>
      {busy && <button onClick={() => window.mark3.cancelLlm()}>{ui("Interrompi")}</button>}
      {error && <div role="alert">{error}</div>}
    </div>
  );
}
