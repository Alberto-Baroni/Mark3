import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { McpPanel, execute } from "./mcp";
import type { McpStatus } from "../desktop/mcp";
import { AI, type Fix } from "./ai";
import { Divider } from "./resize";
import { Proof } from "./proof";
import { Diagram } from "./diagram";
import { Panel } from "./panels";
import { markup, enrich } from "./render";
import { listenForColumns, writing } from "./live";
import { destination } from "./export";
import type { Entry } from "../desktop/links";
import type { Library } from "../desktop/repository";
import "./style.css";
import { GoTo, MarkdownCheck, Position } from "./assistance";
import { startCompletion } from "@codemirror/autocomplete";

import { DocumentTab } from "./editor";
import type { Api } from "../desktop/preload";
declare global {
  interface Window {
    mark3: Api;
  }
}
function Tree({
  files,
  active,
  open,
  prefix = "",
}: {
  files: string[];
  active: string;
  open: (id: string) => void;
  prefix?: string;
}) {
  const dirs = new Map<string, string[]>();
  const leaves: string[] = [];
  for (const id of files) {
    const rest = id.slice(prefix.length);
    const slash = rest.indexOf("/");
    if (slash < 0) leaves.push(id);
    else {
      const dir = rest.slice(0, slash);
      if (!dirs.has(dir)) dirs.set(dir, []);
      dirs.get(dir)!.push(id);
    }
  }
  return (
    <>
      {[...dirs].map(([dir, items]) => (
        <details key={dir} open={items.includes(active) || undefined}>
          <summary>{dir}</summary>
          <Tree
            files={items}
            active={active}
            open={open}
            prefix={prefix + dir + "/"}
          />
        </details>
      ))}
      {leaves.map((id) => (
        <button
          key={id}
          title={id}
          className={id === active ? "selected" : ""}
          onClick={() => open(id)}
        >
          {id.slice(prefix.length)}
        </button>
      ))}
    </>
  );
}

function App() {
  const [lib, setLib] = useState<Library>();
  const [entries, index] = useState<Entry[]>([]);
  const [mcp, setMcp] = useState<McpStatus>();
  const [fix, setFix] = useState<Fix>();
  function ai(f?: Fix) {
    setFix(f);
    panelSet("AI");
  }
  const [panel, panelSet] = useState("");
  const [focus, setFocus] = useState(false),
    [typewriter, setTypewriter] = useState(false);
  const [css, theme] = useState("");
  const [query, querySet] = useState(""),
    [hits, results] = useState<string[]>([]);
  useEffect(
    () =>
      window.mark3.index((list) => {
        index(list);
        setLib((old) => (old ? { ...old, files: list.map((e) => e.id) } : old));
      }, setError),
    [],
  );
  useEffect(() => {
    let valid = true;
    const handle = setTimeout(() => {
      if (query)
        window.mark3
          .search(query)
          .then((list) => {
            if (valid) results(list);
          })
          .catch((e) => setError(String(e)));
    }, 140);
    return () => {
      valid = false;
      clearTimeout(handle);
    };
  }, [query, entries]);
  async function reset(id?: string) {
    if (!(await release(tabs))) return;
    setTabs([]);
    setTab(undefined);
    if (id) await show(id, "", true);
  }

  const [tabs, setTabs] = useState<DocumentTab[]>([]);
  const [tab, setTab] = useState<DocumentTab>();
  const [, refresh] = React.useReducer((n) => n + 1, 0);
  const editor = useRef<HTMLDivElement>(null);
  const active = tab?.id ?? "";
  const [preview, setPreview] = useState<{ tab: DocumentTab; text: string }>();
  const body = tab && preview?.tab === tab ? preview.text : (tab?.text ?? "");
  useEffect(() => {
    if (!tab) return;
    const timer = setTimeout(() => setPreview({ tab, text: tab.text }), 120);
    return () => clearTimeout(timer);
  }, [tab, tab?.text]);
  const mode = tab?.mode;
  const [numbers, setNumbers] = useState(
    () => localStorage.getItem("lineNumbers") !== "off",
  );
  const [tool, setTool] = useState<"goto" | "check" | "proof" | "">("");
  useEffect(() => {
    setTool("");
  }, [tab]);
  useEffect(() => {
    localStorage.setItem("lineNumbers", numbers ? "on" : "off");
    tab?.view.requestMeasure();
  }, [numbers, tab]);
  function assist(next: "goto" | "check" | "suggest" | "numbers") {
    if (!tab) return;
    if (mode === "read") switchMode("edit");
    if (next === "numbers") {
      setNumbers(mode === "read" || !numbers);
      return;
    }
    if (next === "suggest") {
      requestAnimationFrame(() => {
        tab.view.focus();
        startCompletion(tab.view);
      });
    } else if (next === "goto") {
      setTool("goto");
      requestAnimationFrame(() =>
        document.querySelector<HTMLInputElement>("#goto")?.select(),
      );
    } else setTool(tool === "check" ? "" : "check");
  }
  const serial = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [dark, setDark] = useState(false);
  const [outline, setOutline] = useState<HTMLElement[]>([]);
  const article = useRef<HTMLElement>(null);
  const anchor = useRef("");
  const lock = useRef(false);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    const focused = tab?.view.hasFocus;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(String(e));
    } finally {
      lock.current = false;
      setBusy(false);
      if (focused)
        requestAnimationFrame(() => {
          if (tab?.view.dom.isConnected) tab.view.focus();
        });
    }
  }

  function add(doc: DocumentTab) {
    setTabs((prev) => [...prev, doc]);
    setTab(doc);
  }
  function create() {
    add(
      new DocumentTab(
        crypto.randomUUID(),
        "Senza titolo " + ++serial.current + ".md",
        "",
        undefined,
        refresh,
        setError,
      ),
    );
  }
  async function show(id: string, hash = "", fresh = false) {
    const found = !fresh && tabs.find((t) => t.id === id);
    const key = crypto.randomUUID();
    const text = found ? "" : await window.mark3.read(id, key);
    anchor.current = hash;
    if (found) {
      found.mode = "read";
      setTab(found);
      refresh();
    } else
      add(
        new DocumentTab(key, id.split("/").pop()!, text, id, refresh, setError),
      );
  }
  async function save(doc: DocumentTab, as = false) {
    const result = await window.mark3.save(doc.key, doc.name, doc.text, as);
    if (!result) return false;
    doc.id = result.id;
    doc.name = result.name;
    doc.saved = doc.text;
    doc.recovered = false;
    const id = result.id;
    if (id)
      setLib((old) =>
        old && !old.files.includes(id)
          ? { ...old, files: [...old.files, id].sort() }
          : old,
      );
    clearTimeout(doc.timer);
    doc.timer = undefined;
    refresh();
    await window.mark3.draft(doc.key);
    return true;
  }
  async function release(docs: DocumentTab[]) {
    for (const doc of docs) {
      if (!doc.dirty) continue;
      const choice = await window.mark3.confirm(doc.id ?? doc.name);
      if (choice === 2 || (choice === 0 && !(await save(doc)))) return false;
    }
    for (const doc of docs) {
      clearTimeout(doc.timer);
      doc.timer = undefined;
    }
    await Promise.all(docs.map((doc) => window.mark3.forget(doc.key)));
    for (const doc of docs) doc.destroy();
    return true;
  }
  function choose(single: boolean) {
    void run(async () => {
      const next = await window.mark3.choose(single);
      if (!next || !(await release(tabs))) return;
      await window.mark3.activate();
      setMcp(undefined);
      index([]);
      setLib(next);
      querySet("");
      setFilter("");
      setTabs([]);
      setTab(undefined);
      if (next.initial) await show(next.initial, "", true);
    });
  }
  React.useLayoutEffect(() =>
    window.mark3.mcpListen(async (cmd) => {
      if (!lib || !mcp) throw Error("Sessione MCP non attiva");
      if (lock.current || (panel && panel !== "MCP"))
        throw Error("Mark3 occupato, riprova");
      if (
        !mcp.write &&
        ["mark3_edit", "mark3_save", "mark3_create"].includes(cmd.tool)
      )
        throw Error("Sola lettura");
      lock.current = true;
      setBusy(true);
      try {
        if (cmd.tool === "mark3_create" && cmd.id) {
          const id = cmd.id;
          if (
            tabs.some((t) => t.id === id) ||
            !(await window.mark3.mcpCreate(id, cmd.text ?? ""))
          )
            throw Error(
              "Creazione non riuscita. Verifica cartella, nome e file già presenti.",
            );
          setLib((old) =>
            old && !old.files.includes(id)
              ? { ...old, files: [...old.files, id] }
              : old,
          );
          await show(id);
          return { id, created: true };
        }
        return await execute(
          cmd,
          lib,
          tabs,
          tab,
          entries,
          async (id, mode) => {
            let doc = tabs.find((t) => t.id === id);
            if (!doc) {
              const key = crypto.randomUUID();
              const text = await window.mark3.read(id, key);
              doc = new DocumentTab(
                key,
                id.split("/").pop()!,
                text,
                id,
                refresh,
                setError,
              );
              add(doc);
            } else setTab(doc);
            if (mode) doc.mode = mode;
            refresh();
            return doc;
          },
          save,
        );
      } finally {
        lock.current = false;
        setBusy(false);
      }
    }),
  );
  function close(doc: DocumentTab) {
    void run(async () => {
      if (!(await release([doc]))) return;
      const rest = tabs.filter((t) => t !== doc);
      setTabs(rest);
      if (doc === tab) setTab(rest[Math.max(0, tabs.indexOf(doc) - 1)]);
    });
  }
  function switchMode(next: DocumentTab["mode"]) {
    if (tab) {
      if (next === "read") setTool("");
      tab.mode = next;
      refresh();
    }
  }
  function proof() {
    if (mode === "read") switchMode("edit");
    setTool("proof");
  }
  function search() {
    if (!tab) return;
    if (tab.mode === "read") switchMode("edit");
    requestAnimationFrame(() => tab.search());
  }
  useEffect(() => {
    void run(async () => {
      for (const d of await window.mark3.recover())
        add(
          new DocumentTab(
            d.key,
            d.name,
            d.text,
            undefined,
            refresh,
            setError,
            true,
          ),
        );
    });
  }, []);
  React.useLayoutEffect(() => {
    if (editor.current && tab) tab.attach(editor.current, dark);
    document
      .querySelector(".tabs .selected")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab, dark, mode]);
  React.useLayoutEffect(() => {
    const off = window.mark3.closing(
      () =>
        void run(async () => {
          if (
            (panel === "Mermaid" || panel === "AI") &&
            !window.confirm(
              "Chiudere Mark3 e scartare eventuali proposte non applicate?",
            )
          )
            return;
          if (await release(tabs)) window.mark3.exit();
        }),
    );
    function shortcut(e: KeyboardEvent) {
      if (e.key === "Escape" && e.shiftKey) {
        theme("");
        return;
      }
      if (panel === "Mermaid" || panel === "AI") return;
      if (panel) {
        if (
          e.key === "Escape" &&
          !document.querySelector(".panel fieldset:disabled")
        )
          panelSet("");
        return;
      }
      if (e.key === "F7" && tab) {
        e.preventDefault();
        proof();
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.shiftKey && e.key.toLowerCase() === "m" && tab) {
        e.preventDefault();
        e.stopPropagation();
        if (!lock.current) assist("check");
        return;
      }
      const commands: Record<string, () => void> = {
        g: () => assist("goto"),
        " ": () => assist("suggest"),
        n: create,
        o: () => choose(!e.shiftKey),
        s: () => tab && void run(() => save(tab, e.shiftKey).then(() => {})),
        w: () => tab && close(tab),
        f: search,
        h: search,
        e: () => switchMode(mode === "read" ? "edit" : "read"),
        r: () => {},
        p: () => switchMode("split"),
      };
      const command = commands[e.key.toLowerCase()];
      if (command) {
        e.preventDefault();
        e.stopPropagation();
        if (!lock.current) command();
      }
    }
    window.addEventListener("keydown", shortcut, true);
    return () => {
      off();
      window.removeEventListener("keydown", shortcut, true);
    };
  });
  useEffect(() => {
    if (tab && !panel && mode !== "read") return listenForColumns(tab.view);
  }, [tab, mode, panel]);
  function jump(hash: string) {
    const target = Array.from(
      article.current?.querySelectorAll("[id]") ?? [],
    ).find((el) => el.id === hash);
    if (target) target.scrollIntoView();
    else setError("Sezione non trovata · " + hash);
  }
  useEffect(() => {
    if (tab)
      tab.view.dispatch({
        effects: tab.writing.reconfigure(
          writing(active, tab.key, mode === "live", focus, typewriter, entries),
        ),
      });
  }, [tab, active, mode, focus, typewriter, entries]);
  useEffect(() => {
    const el = article.current;
    if (!el) {
      setOutline([]);
      return;
    }
    el.innerHTML = markup(body);
    setOutline(
      Array.from(el.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6")),
    );
    void enrich(el, active, tab?.key);
    if (anchor.current) jump(anchor.current);
    anchor.current = "";
  }, [tab, body, active]);
  function follow(e: React.MouseEvent) {
    const target = e.target as HTMLElement;
    const b = target.closest<HTMLElement>("button[data-target]");
    if (b) {
      jump(b.dataset.target!);
      return;
    }
    const link = target.closest("a");
    if (!link) return;
    e.preventDefault();
    const href = link.getAttribute("href") || "";
    void run(async () => {
      const { target, hash } = destination(active, href, lib?.files ?? []);
      if (target === active && hash) {
        jump(hash);
        return;
      }
      if (!target)
        throw Error("Collegamento non disponibile o ambiguo · " + href);
      if (target !== active) await show(target, hash);
      else article.current?.parentElement?.scrollTo(0, 0);
    });
  }
  const contents = (
    <nav>
      {outline.map((h, i) => (
        <button
          key={i}
          className={h.tagName}
          title={h.innerText}
          onClick={() => {
            if (mode === "edit" || mode === "live") switchMode("split");
            requestAnimationFrame(() => h.scrollIntoView());
          }}
        >
          {h.innerText}
        </button>
      ))}
    </nav>
  );
  const incoming = entries.filter((e) => e.links.includes(active));
  const entry = entries.find((e) => e.id === active);
  function navigate(id: string) {
    panelSet("");
    void run(() => show(id));
  }
  const visible =
    lib?.files.filter((f) => f.toLowerCase().includes(filter.toLowerCase())) ??
    [];
  return (
    <div inert={busy} className={dark ? "app dark" : "app"}>
      <style>{css}</style>
      {panel === "AI" && tab ? (
        <AI tab={tab} fix={fix} close={() => panelSet("")} />
      ) : panel === "MCP" ? (
        <McpPanel
          status={mcp}
          set={setMcp}
          close={() => panelSet("")}
          library={lib}
        />
      ) : panel === "Mermaid" && tab ? (
        <Diagram tab={tab} close={() => panelSet("")} />
      ) : (
        panel && (
          <Panel
            panel={panel}
            tab={tab}
            entries={entries}
            files={lib?.files ?? []}
            tabs={tabs}
            showHistory={() => panelSet("Storico file")}
            close={() => panelSet("")}
            open={navigate}
            reset={reset}
            theme={theme}
          />
        )
      )}
      <header inert={!!panel}>
        <strong>Mark3</strong>
        <button className="primary" onClick={() => choose(false)}>
          Apri repository
        </button>
        <button onClick={() => choose(true)}>Apri file</button>
        <button onClick={create} title="Ctrl+N">
          Nuovo
        </button>
        <button
          disabled={!tab}
          onClick={() =>
            tab &&
            void run(async () => {
              await save(tab);
            })
          }
          title="Ctrl+S"
        >
          Salva
        </button>
        <button
          disabled={!tab}
          onClick={() =>
            tab &&
            void run(async () => {
              await save(tab, true);
            })
          }
          title="Ctrl+Maiusc+S"
        >
          Salva con nome
        </button>
        <span className="grow" />
        <button
          aria-pressed={!!mcp}
          className={mcp ? "selected" : ""}
          onClick={() => panelSet("MCP")}
        >
          {mcp ? (mcp.write ? "MCP · Scrittura" : "MCP · Lettura") : "MCP"}
        </button>
        <button onClick={() => panelSet("Esporta")} disabled={!tab && !lib}>
          Esporta
        </button>
        <button onClick={() => setDark(!dark)}>
          {dark ? "Tema chiaro" : "Tema scuro"}
        </button>
      </header>
      <aside inert={!!panel}>
        <div className="menu">
          {["Grafo", "Organizza", "Git", "Scrittura"].map((label) => (
            <button key={label} onClick={() => panelSet(label)}>
              {label}
            </button>
          ))}
        </div>
        <label>Repository</label>
        {lib && (
          <>
            <b>{lib.name}</b>
            <button onClick={() => window.mark3.refresh()}>
              Aggiorna indice
            </button>
            <input
              placeholder="Cerca testo, tag:, path:…"
              value={query}
              onChange={(e) => querySet(e.target.value)}
            />
            {query && (
              <div className="hits">
                {hits.length} risultati
                {hits.map((id) => (
                  <button key={id} onClick={() => navigate(id)}>
                    {id}
                  </button>
                ))}
              </div>
            )}
            <input
              placeholder="Filtra percorsi…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <Tree
              files={visible}
              active={active}
              open={(id) => void run(() => show(id))}
            />
            {!visible.length && "Nessun documento"}
          </>
        )}
      </aside>
      <Divider pane="repository" inert={!!panel} />
      <main inert={!!panel}>
        {!!tabs.length && (
          <div className="tabs">
            {tabs.map((doc) => (
              <div key={doc.key} className={tab === doc ? "selected" : ""}>
                <button title={doc.id ?? doc.name} onClick={() => setTab(doc)}>
                  {doc.dirty ? "● " : ""}
                  {doc.name}
                </button>
                <button
                  aria-label={"Chiudi " + (doc.id ?? doc.name)}
                  onClick={() => close(doc)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        {tab && (
          <div className="tools">
            <button
              aria-pressed={mode === "read"}
              onClick={() => switchMode("read")}
            >
              Lettura
            </button>
            <button
              aria-pressed={mode === "edit"}
              onClick={() => switchMode("edit")}
            >
              Modifica
            </button>
            <button
              aria-pressed={mode === "split"}
              onClick={() => switchMode("split")}
            >
              Affianca
            </button>
            <span className="grow" />
            <button
              aria-pressed={mode === "live"}
              onClick={() => switchMode("live")}
            >
              Live
            </button>
            <button
              aria-pressed={focus}
              onClick={() => {
                setFocus(!focus);
                if (mode === "read") switchMode("live");
              }}
            >
              Focus
            </button>
            <button
              aria-pressed={typewriter}
              title="Macchina da scrivere"
              onClick={() => {
                setTypewriter(!typewriter);
                if (mode === "read") switchMode("edit");
              }}
            >
              Macchina da scrivere
            </button>
            <button
              onClick={() =>
                tab &&
                void run(async () => {
                  const text = await window.mark3.insert(tab.key);
                  if (text) {
                    switchMode("edit");
                    tab.view.dispatch(tab.view.state.replaceSelection(text));
                  }
                })
              }
            >
              Immagine
            </button>
            <button onClick={() => panelSet("Mermaid")}>Mermaid</button>
            <button onClick={() => ai()}>Assistente IA</button>
            <button
              title="F7"
              aria-pressed={tool === "proof"}
              onClick={() => (tool === "proof" ? setTool("") : proof())}
            >
              Correttore
            </button>
            <button onClick={search} title="Ctrl+F">
              Cerca e sostituisci
            </button>
          </div>
        )}
        {tab && mode !== "read" && (
          <Proof
            key={tab.key}
            tab={tab}
            open={tool === "proof"}
            fix={ai}
            show={proof}
            close={() => setTool("")}
          />
        )}
        {tab && tool === "goto" && (
          <GoTo key={tab.key} tab={tab} close={() => setTool("")} />
        )}
        {tab && tool === "check" && (
          <MarkdownCheck
            fix={ai}
            key={tab.key}
            tab={tab}
            close={() => setTool("")}
          />
        )}
        {tab && mode !== "read" && (tool === "proof" || tool === "check") && (
          <Divider key={tool} pane={tool} />
        )}
        {tab?.recovered && (
          <div className="notice">
            Bozza recuperata · Salva con nome per conservarla.
          </div>
        )}
        {error && (
          <button role="alert" onClick={() => setError("")}>
            {error} ×
          </button>
        )}
        <div className={"workspace " + mode + (numbers ? "" : " hide-numbers")}>
          {tab && <div ref={editor} className="source" />}
          {mode === "split" && <Divider pane="source" />}
          <section key={tab?.key}>
            {tab ? (
              <article ref={article} onClick={follow} key={active} />
            ) : (
              <div className="welcome">
                <label>Mark3 / 1.5.0</label>
                <h1>
                  {lib ? "Seleziona un documento" : "La tua libreria Markdown"}
                </h1>
                <p>
                  {lib
                    ? "Usa il pannello laterale o apri un altro repository."
                    : "Apri una cartella per leggere i documenti e seguire i collegamenti tra file."}
                </p>
                <button className="primary" onClick={() => choose(false)}>
                  Apri repository
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
      <Divider pane="outline" inert={!!panel} />
      <aside inert={!!panel}>
        {tab && (
          <button
            className="selected"
            onClick={() => panelSet("Storico file")}
            title="Git · Cronologia, blame e confronto"
          >
            Storico file
          </button>
        )}
        {tab && (
          <div className="editor-actions">
            <label>Editor</label>
            <button
              aria-label="Numeri di riga"
              aria-pressed={numbers && mode !== "read"}
              onClick={() => assist("numbers")}
            >
              Numeri di riga
            </button>
            <button onClick={() => assist("goto")} title="Ctrl+G">
              Vai alla riga…
            </button>
            <button
              aria-label="Verifica Markdown"
              aria-pressed={tool === "check"}
              onClick={() => assist("check")}
              title="Ctrl+Maiusc+M"
            >
              Verifica Markdown
            </button>
            <button onClick={() => assist("suggest")} title="Ctrl+Spazio">
              Suggerimenti
            </button>
          </div>
        )}
        <label>Struttura</label>
        {contents}
        {entry && (
          <>
            <label>In uscita</label>
            {entry.links.map((id) => (
              <button key={id} onClick={() => navigate(id)}>
                {id}
              </button>
            ))}
            <label>In entrata</label>
            {incoming.map((e) => (
              <button key={e.id} onClick={() => navigate(e.id)}>
                {e.id}
              </button>
            ))}
            {!!entry.broken.length && (
              <p className="problem">
                Da verificare · {entry.broken.join(", ")}
              </p>
            )}
          </>
        )}
      </aside>
      <footer>
        {busy ? "Caricamento…" : (lib?.files.length ?? 0) + " documenti"}
        <span className="grow">{active || tab?.name}</span>
        {tab && mode !== "read" && (
          <Position tab={tab} open={() => assist("goto")} />
        )}
        {tab?.dirty ? "Modifiche non salvate · " : ""}UTF-8
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
