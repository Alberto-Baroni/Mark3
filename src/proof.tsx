import { ui } from "./locale";
import { useEffect, useMemo, useState } from "react";
import { Decoration, EditorView } from "@codemirror/view";
import { StateEffect, StateField } from "@codemirror/state";
import type { DocumentTab } from "./editor";
import { prose, yamlLanguage } from "./prose";
type Issue = {
  from: number;
  to: number;
  word: string;
  message?: string;
  options?: string[];
};
const set = StateEffect.define<Issue[]>();
export const proofMarks = StateField.define({
  create: () => Decoration.none,
  update(old, tr) {
    for (const e of tr.effects)
      if (e.is(set))
        return Decoration.set(
          e.value.map((i) =>
            Decoration.mark({
              class: i.message ? "grammar-error" : "spell-error",
              attributes: { title: i.message || ui("Ortografia · clic destro") },
            }).range(i.from, i.to),
          ),
          true,
        );
    return tr.docChanged ? Decoration.none : old;
  },
  provide: (f) => EditorView.decorations.from(f),
});
const names: Record<string, string> = {
  "it-IT": "Italiano",
  "en-US": "English US",
  "en-GB": "English UK",
  "fr-FR": "Français",
  "de-DE": "Deutsch",
  "es-ES": "Español",
};
function read(key: string) {
  return localStorage.getItem("proof:" + key) || "";
}
function save(key: string, value: string) {
  localStorage.setItem("proof:" + key, value);
}
export function useProofPreferences(tab?: DocumentTab) {
  const [scope, root] = useState<string>();
  const [lt, configure] = useState(false);
  const [busy, wait] = useState(false);
  const [, update] = useState(0);
  useEffect(() => {
    let active = true;
    window.mark3.proofScope().then((path) => {
      if (active) root(path);
    });
    return () => { active = false; };
  }, [tab]);
  useEffect(() => {
    window.mark3.grammarConfig().then(configure);
  }, []);
  return {
    scope, lt, configure, busy, wait,
    enabled: read("enabled") !== "off",
    ignoreCaps: read("ignoreCaps") !== "off",
    refresh: () => update((n) => n + 1),
  };
}
export type ProofPreferences = ReturnType<typeof useProofPreferences>;

function languageSettings(scope: string | undefined, tab?: Pick<DocumentTab, "text" | "id"> & { key?: string }) {
  const repo = "repo:" + scope;
  const doc = tab ? repo + "/" + (tab.id || tab.key) : "default";
  const yaml = yamlLanguage(tab?.text ?? "");
  const auto = Object.keys(names).find(
    (k) => k.toLowerCase() === yaml || k.split("-")[0] === yaml,
  );
  const automatic = (tab && (auto || read(repo))) || read("default") || "it-IT";
  const lang = read(doc) || automatic;
  const extraKey = "proof:extra:" + doc;
  const override = localStorage.getItem(extraKey);
  const extra = override ??
    (tab && localStorage.getItem("proof:extra:" + repo)) ??
    localStorage.getItem("proof:extra:default") ??
    (lang === "it-IT" ? "en-US" : "");
  return { repo, doc, automatic, lang, extraKey, override, extra };
}

function selectedLanguages(lang: string, extra: string) {
  const selected = new Set(extra.split(","));
  return [lang, ...Object.keys(names).filter((k) => k !== lang && selected.has(k))];
}

function useLanguages(scope: string | undefined, tab?: DocumentTab) {
  const settings = languageSettings(scope, tab);
  const { lang, extra } = settings;
  const languages = useMemo(() => selectedLanguages(lang, extra), [lang, extra]);
  return { ...settings, languages };
}

async function spelling(text: string, languages: string[], repo: string, ignoreCaps: boolean) {
  const masked = prose(text);
  const known = new Set(
    languages.flatMap((code) => [
      ...read("personal:" + code).split("\n"),
      ...read("words:" + repo + ":" + code).split("\n"),
    ]),
  );
  const words: Issue[] = [];
  for (const m of masked.matchAll(
    /[\p{L}\p{M}]+(?:[''][\p{L}\p{M}]+)*/gu,
  )) {
    const word = m[0];
    if (
      word.length < 2 ||
      word.length > 80 ||
      (ignoreCaps && /^\p{Lu}{2,}$/u.test(word.normalize("NFC"))) ||
      known.has(word.toLowerCase())
    )
      continue;
    words.push({ word, from: m.index!, to: m.index! + word.length });
  }
  const bad = new Set(
    await window.mark3.spell(languages, [
      ...new Set(words.map((i) => i.word)),
    ]),
  );
  return words.filter((i) => bad.has(i.word));
}

export async function checkSpelling(id: string, text: string) {
  const { repo, lang, extra } = languageSettings(await window.mark3.proofScope(), { id, text });
  const languages = selectedLanguages(lang, extra);
  const ignoreCaps = read("ignoreCaps") !== "off";
  return { languages, ignoreCaps, issues: await spelling(text, languages, repo, ignoreCaps) };
}

export function ProofSettings({ tab, prefs }: {
  tab?: DocumentTab;
  prefs: ProofPreferences;
}) {
  const { scope, enabled, ignoreCaps, refresh, lt, configure, busy, wait } = prefs;
  const [defaults, setDefaults] = useState(!tab);
  const [error, fail] = useState("");
  const { repo, doc, automatic, lang, languages, extraKey, override } =
    useLanguages(scope, defaults ? undefined : tab);
  async function setup() {
    wait(true);
    fail("");
    try {
      configure(await window.mark3.grammarConfig(lt ? "disable" : "select"));
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="proof-settings" aria-label={ui("Correttore")}>
      <h3>{ui("Correttore")}</h3>
      <div>
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={() => {
              save("enabled", enabled ? "off" : "on");
              refresh();
            }}
          />{" "}
          Hunspell
        </label>
        <label title={ui("Salta tutte le parole scritte interamente in maiuscolo, come UI e SDK")}>
          <input
            type="checkbox"
            checked={ignoreCaps}
            onChange={(e) => {
              save("ignoreCaps", e.target.checked ? "on" : "off");
              refresh();
            }}
          />{" "}
          {ui("Ignora sigle maiuscole")}
        </label>
      </div>
      <div>
        {tab && (
          <label>
            {ui("Lingue per")}
            <select value={defaults ? "default" : "doc"}
              onChange={(e) => setDefaults(e.target.value === "default")}>
              <option value="doc">{ui("Documento corrente")}</option>
              <option value="default">{ui("Impostazioni predefinite")}</option>
            </select>
          </label>
        )}
        <span>{ui("Lingua principale")}</span>{" "}
        <select
          aria-label={defaults ? ui("Lingua predefinita") : ui("Lingua documento")}
          title={ui("Lingua principale per ortografia e grammatica")}
          value={defaults ? lang : read(doc)}
          onChange={(e) => {
            save(doc, e.target.value);
            refresh();
          }}
        >
          {!defaults && <option value="">
            Auto · {names[automatic]}
          </option>}
          {Object.entries(names).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {!defaults && scope && tab?.id && (
          <button
            onClick={() => {
              save(repo, lang);
              save("extra:" + repo, languages.slice(1).join(","));
              refresh();
            }}
          >
            {ui("Usa per repository")}
          </button>
        )}
      </div>
      <div role="group" aria-label={ui("Altre lingue per l'ortografia")}>
        {ui("Anche in")}
        {Object.entries(names).map(([code, name]) =>
          code === lang ? null : (
            <label key={code}>
              <input
                type="checkbox"
                checked={languages.includes(code)}
                onChange={(e) => {
                  const others = languages.slice(1);
                  const next = e.target.checked
                    ? [...others, code]
                    : others.filter((k) => k !== code);
                  localStorage.setItem(extraKey, next.join(","));
                  refresh();
                }}
              />{" "}
              {name}
            </label>
          ),
        )}
        {override !== null && (
          <button
            onClick={() => {
              localStorage.removeItem(extraKey);
              refresh();
            }}
          >
            {ui("Ripristina lingue aggiuntive")}
          </button>
        )}
      </div>
      <div>
        <button disabled={busy} onClick={setup}>
          {lt ? ui("Disattiva") : ui("Configura")} LanguageTool
        </button>
        <small>{ui("La grammatica usa la lingua principale. Le modifiche si salvano subito.")}</small>
      </div>
      {error && <div role="alert">{error}</div>}
    </section>
  );
}

export function Proof({
  prefs,
  settings,
  fix,
  tab,
  open,
  show,
  close,
}: {
  prefs: ProofPreferences;
  settings: () => void;
  tab: DocumentTab;
  fix: (f: import("./ai").Fix) => void;
  open: boolean;
  show: () => void;
  close: () => void;
}) {
  const text = tab.text,
    view = tab.view;
  const [rev, refresh] = useState(0);
  const [errors, spell] = useState<Issue[]>([]),
    [grammar, check] = useState<Issue[]>([]);
  const [ignored, ignore] = useState<string[]>([]),
    [once, skip] = useState<Issue[]>([]);
  const [index, select] = useState(0),
    [options, suggest] = useState<string[]>([]);
  const [status, info] = useState(""),
    [error, fail] = useState("");
  const { scope, enabled, ignoreCaps, lt, busy, wait } = prefs;
  const { repo, doc, automatic, lang, languages } = useLanguages(scope, tab);
  const personal = "personal:" + lang,
    local = "words:" + repo + ":" + lang;

  useEffect(() => {
    let active = true;
    spell([]);
    check([]);
    skip([]);
    select(0);
    info("");
    fail("");
    if (!enabled || scope === undefined) return;
    info(ui("Controllo…"));
    const timer = setTimeout(async () => {
      try {
        const issues = await spelling(text, languages, repo, ignoreCaps);
        if (active) {
          spell(issues);
          info("");
        }
      } catch (e) {
        if (active) {
          fail(String(e));
          info("");
        }
      }
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [text, languages, scope, rev, enabled, ignoreCaps, doc, lt]);
  const all = useMemo(
    () =>
      [...errors, ...grammar]
        .filter(
          (i) => !ignored.includes(i.word.toLowerCase()) && !once.includes(i),
        )
        .sort((a, b) => a.from - b.from),
    [errors, grammar, ignored, once],
  );
  const i = all[index] || all[0];
  useEffect(() => {
    if (index >= all.length) select(0);
  }, [index, all.length]);
  useEffect(() => {
    if (!tab.disposed && tab.text === text)
      view.dispatch({ effects: set.of(all) });
    return () => {
      if (!tab.disposed) view.dispatch({ effects: set.of([]) });
    };
  }, [all]);
  useEffect(() => {
    let active = true;
    suggest([]);
    if (open && i) {
      if (i.options) suggest(i.options);
      else
        window.mark3
          .spell(languages, [], i.word)
          .then((v) => {
            if (active) suggest(v);
          })
          .catch((e) => {
            if (active) fail(String(e));
          });
    }
    return () => {
      active = false;
    };
  }, [open, i, languages]);
  function go(n: number) {
    if (!all.length) return;
    const p = (n + all.length) % all.length;
    select(p);
    const { from, to } = all[p];
    if (tab.text === text)
      view.dispatch({
        selection: { anchor: from, head: to },
        scrollIntoView: true,
      });
  }
  useEffect(() => {
    function menu(e: MouseEvent) {
      const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
      const n = all.findIndex(
        (it) => pos !== null && it.from <= pos && pos <= it.to,
      );
      if (n >= 0) {
        e.preventDefault();
        show();
        go(n);
      }
    }
    view.dom.addEventListener("contextmenu", menu);
    return () => view.dom.removeEventListener("contextmenu", menu);
  });
  async function verify() {
    wait(true);
    fail("");
    try {
      const masked = prose(text);
      const matches = await window.mark3.grammar(lang, masked);
      if (
        text !== tab.text ||
        lang !== (read(doc) || automatic) ||
        read("enabled") === "off"
      )
        return;
      const items = matches.flatMap((m) => {
        const from = m.offset,
          to = from + m.length,
          word = text.slice(from, to);
        if (
          m.rule.issueType === "misspelling" ||
          !word.trim() ||
          word !== masked.slice(from, to) ||
          to > text.length
        )
          return [];
        return [
          {
            from,
            to,
            word,
            message: m.message,
            options: m.replacements.slice(0, 6).map((r) => r.value),
          },
        ];
      });
      check(items);
      select(0);
      info("LanguageTool · " + items.length);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  if (!open) return null;
  return (
    <div className="proof">
      <div>
        <button onClick={settings}>{ui("Impostazioni correttore")}</button>
        <span>{enabled ? languages.map((k) => names[k]).join(" + ") : ui("Hunspell disattivato")}</span>
        {lt && (
          <button disabled={busy || !enabled} onClick={verify}>
            {busy ? ui("Analisi…") : ui("Verifica grammatica")}
          </button>
        )}
        <button aria-label={ui("Chiudi correttore")} onClick={close}>
          ×
        </button>
      </div>
      {error && <div role="alert">{error}</div>}
      <div>
        {status} {enabled && <span>{all.length} {ui("segnalazioni")}</span>}
        {i && (
          <>
            <button onClick={() => go(index - 1)}>‹</button>
            <button onClick={() => go(all.indexOf(i))}>
              {ui("Riga")}{" "}
              {
                view.state.doc.lineAt(Math.min(i.from, view.state.doc.length))
                  .number
              }{" "}
              · {i.word.slice(0, 70)}
            </button>
            <button onClick={() => go(index + 1)}>›</button>
            {i.message}
            {options.map((v, n) => (
              <button
                className="primary"
                key={n}
                onClick={() => {
                  if (tab.text === text && text.slice(i.from, i.to) === i.word)
                    view.dispatch({
                      changes: { from: i.from, to: i.to, insert: v },
                    });
                }}
              >
                {v || ui("Elimina")}
              </button>
            ))}
            <button
              onClick={() => {
                if (tab.text !== text) return;
                const doc = view.state.doc;
                fix({
                  from: doc.lineAt(i.from).from,
                  to: doc.lineAt(i.to).to,
                  reason:
                    languages.join(", ") +
                    " · " +
                    (i.message || ui("Controlla l’ortografia di ") + i.word),
                });
              }}
            >
              {ui("Suggerisci correzione con IA")}
            </button>
            <button onClick={() => skip([...once, i])}>{ui("Ignora")}</button>
            <button onClick={() => ignore([...ignored, i.word.toLowerCase()])}>
              {ui("Ignora tutte")}
            </button>
            {!i.message &&
              [personal, ...(scope && tab.id ? [local] : [])].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    save(k, read(k) + "\n" + i.word.toLowerCase());
                    refresh(rev + 1);
                  }}
                >
                  {k === personal ? ui("+ Personale") : "+ Repository"}
                </button>
              ))}
          </>
        )}
      </div>
    </div>
  );
}
