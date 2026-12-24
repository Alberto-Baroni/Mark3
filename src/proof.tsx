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
              attributes: { title: i.message || "Ortografia · clic destro" },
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
export function Proof({
  fix,
  tab,
  open,
  show,
  close,
}: {
  tab: DocumentTab;
  fix: (f: import("./ai").Fix) => void;
  open: boolean;
  show: () => void;
  close: () => void;
}) {
  const text = tab.text,
    view = tab.view;
  const [scope, root] = useState<string>(),
    [rev, refresh] = useState(0);
  const [errors, spell] = useState<Issue[]>([]),
    [grammar, check] = useState<Issue[]>([]);
  const [ignored, ignore] = useState<string[]>([]),
    [once, skip] = useState<Issue[]>([]);
  const [index, select] = useState(0),
    [options, suggest] = useState<string[]>([]);
  const [lt, configure] = useState(false),
    [busy, wait] = useState(false),
    [status, info] = useState(""),
    [error, fail] = useState("");
  const [enabled, toggle] = useState(read("enabled") !== "off");
  const repo = "repo:" + scope,
    doc = repo + "/" + (tab.id || tab.key);
  const yaml = yamlLanguage(text);
  const auto = Object.keys(names).find(
    (k) => k.toLowerCase() === yaml || k.split("-")[0] === yaml,
  );
  const lang = read(doc) || auto || read(repo) || "it-IT";
  const personal = "personal:" + lang,
    local = "words:" + repo + ":" + lang;

  useEffect(() => {
    window.mark3.proofScope().then(root);
    window.mark3.grammarConfig().then(configure);
  }, []);
  useEffect(() => {
    let active = true;
    spell([]);
    check([]);
    skip([]);
    select(0);
    info("");
    fail("");
    if (!enabled || scope === undefined) return;
    info("Controllo…");
    const timer = setTimeout(async () => {
      try {
        const masked = prose(text);
        const known = new Set(
          (read(personal) + "\n" + read(local)).split("\n"),
        );
        const words: Issue[] = [];
        for (const m of masked.matchAll(
          /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu,
        )) {
          const word = m[0];
          if (
            word.length < 2 ||
            word.length > 80 ||
            known.has(word.toLowerCase())
          )
            continue;
          words.push({ word, from: m.index!, to: m.index! + word.length });
        }
        const bad = new Set(
          await window.mark3.spell(lang, [
            ...new Set(words.map((i) => i.word)),
          ]),
        );
        if (active) {
          spell(words.filter((i) => bad.has(i.word)));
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
  }, [text, lang, scope, rev, enabled, doc]);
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
          .spell(lang, [], i.word)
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
  }, [open, i, lang]);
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
        lang !== (read(doc) || auto || read(repo) || "it-IT") ||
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
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={() => {
              save("enabled", enabled ? "off" : "on");
              toggle(!enabled);
            }}
          />{" "}
          Hunspell
        </label>
        <select
          aria-label="Lingua documento"
          value={read(doc)}
          onChange={(e) => {
            save(doc, e.target.value);
            refresh(rev + 1);
          }}
        >
          <option value="">
            Auto · {names[auto || read(repo) || "it-IT"]}
          </option>
          {Object.entries(names).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {scope && tab.id && (
          <button
            onClick={() => {
              save(repo, lang);
              refresh(rev + 1);
            }}
          >
            Usa per repository
          </button>
        )}
        <button
          disabled={busy}
          onClick={() =>
            window.mark3
              .grammarConfig(lt ? "disable" : "select")
              .then((v) => {
                configure(v);
                check([]);
                info("");
                fail("");
              })
              .catch((e) => fail(String(e)))
          }
        >
          {lt ? "Disattiva" : "Configura"} LanguageTool
        </button>
        {lt && (
          <button disabled={busy || !enabled} onClick={verify}>
            {busy ? "Analisi…" : "Verifica grammatica"}
          </button>
        )}
        <button aria-label="Chiudi correttore" onClick={close}>
          ×
        </button>
      </div>
      {error && <div role="alert">{error}</div>}
      <div>
        {status} {enabled && <span>{all.length} segnalazioni</span>}
        {i && (
          <>
            <button onClick={() => go(index - 1)}>‹</button>
            <button onClick={() => go(all.indexOf(i))}>
              Riga{" "}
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
                {v || "Elimina"}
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
                    lang +
                    " · " +
                    (i.message || "Controlla l’ortografia di " + i.word),
                });
              }}
            >
              Suggerisci correzione con IA
            </button>
            <button onClick={() => skip([...once, i])}>Ignora</button>
            <button onClick={() => ignore([...ignored, i.word.toLowerCase()])}>
              Ignora tutte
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
                  {k === personal ? "+ Personale" : "+ Repository"}
                </button>
              ))}
          </>
        )}
      </div>
    </div>
  );
}
