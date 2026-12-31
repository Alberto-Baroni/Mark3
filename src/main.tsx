import { ui, language } from "./locale";
import { Help } from "./help";
import { useReading } from "./reading";
import { Vectors, type Conversation } from "./vectors";
import type { Hit } from "../desktop/vectors";
import {
  CircleHelp,
  Settings,
  Clock3,
  Database,
  FolderOpen,
  FileText,
  FilePlus2,
  Save,
  SaveAll,
  ArrowUpFromLine,
  BookOpen,
  PenLine,
  Columns2,
  ScanEye,
  Image,
  Workflow,
  Sigma,
  Sparkles,
  SpellCheck,
  Search,
  RefreshCw,
  Waypoints,
  Sun,
  Moon,
  Network,
  FolderTree,
  GitBranch,
  ListFilter,
  X,
  History,
  CornerDownRight,
  FileCheck2,
  Lightbulb,
  ChevronRight,
  FolderClosed,
  Link2,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { McpPanel, execute } from "./mcp";
import type { McpStatus } from "../desktop/mcp";
import { AI, type Fix } from "./ai";
import { Divider } from "./resize";
import { Proof, useProofPreferences } from "./proof";
import { Diagram } from "./diagram";
import { Formula, formulaItems, previewFormula } from "./formula";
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
import { syncScroll } from "./syncScroll";
import type { Api } from "../desktop/preload";
declare global {
  interface Window {
    mark3: Api;
  }
}
function Tree({
  files,
  ignored,
  modified,
  untracked,
  active,
  open,
  prefix = "",
}: {
  files: string[];
  ignored: ReadonlySet<string>;
  modified: ReadonlySet<string>;
  untracked: ReadonlySet<string>;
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
        <details key={dir} open>
          <summary
            data-ignored={ignored.has(prefix + dir + "/") || undefined}
            title={ignored.has(prefix + dir + "/") ? ui("Cartella ignorata da Git") : undefined}
          >
            <ChevronRight />
            <FolderClosed />
            {dir}
          </summary>
          <Tree
            files={items}
            ignored={ignored}
            modified={modified}
            untracked={untracked}
            active={active}
            open={open}
            prefix={prefix + dir + "/"}
          />
        </details>
      ))}
      {leaves.map((id) => (
        <button
          key={id}
          title={ignored.has(id) ? id + " · " + ui("Ignorato da Git")
            : untracked.has(id) ? id + " · " + ui("Non tracciato da Git")
            : modified.has(id) ? id + " · " + ui("Modifiche da committare") : id}
          data-ignored={ignored.has(id) || undefined}
          data-modified={modified.has(id) || undefined}
          data-untracked={untracked.has(id) || undefined}
          className={id === active ? "file-item selected" : "file-item"}
          onClick={() => open(id)}
        >
          <FileText />
          <span>{id.slice(prefix.length)}</span>
        </button>
      ))}
    </>
  );
}

function App() {
  const [lib, setLib] = useState<Library>();
  const [turns, setTurns] = useState<Conversation>([]);
  const [entries, index] = useState<Entry[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const { ignored, modified, untracked } = React.useMemo(() => ({
    ignored: new Set([...folders, ...entries.filter((e) => e.ignored).map((e) => e.id)]),
    modified: new Set(entries.filter((e) => e.modified).map((e) => e.id)),
    untracked: new Set(entries.filter((e) => e.untracked).map((e) => e.id)),
  }), [entries, folders]);
  const [mcp, setMcp] = useState<McpStatus>();
  const [fix, setFix] = useState<Fix>();
  function ai(f?: Fix) {
    setFix(f);
    panelSet("AI");
  }
  const [help, setHelp] = useState<string>();
  const [updates, setUpdates] = useState<import("../desktop/updateService").UpdateState>();
  useEffect(() => {
    const off = window.mark3.updateListener(setUpdates);
    void window.mark3.updates("status").then(setUpdates);
    return off;
  }, []);
  function installUpdate() {
    if (!window.confirm(ui("Salvare i documenti modificati, installare l’aggiornamento e riavviare Mark3?"))) return;
    void run(async () => {
      try {
        for (const doc of tabs) if (doc.dirty && !(await save(doc))) return;
        if (tabs.some(doc => doc.dirty)) return;
        await window.mark3.updates("install");
      } catch (e) {
        window.alert(String(e));
      }
    });
  }
  const beforeHelp = useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (help === undefined && beforeHelp.current) {
      const target = beforeHelp.current;
      beforeHelp.current = null;
      if (tab && target === tab.view.contentDOM) tab.view.focus();
      else target.focus({ preventScroll: true });
    }
  }, [help]);
  function openHelp() {
    if (lock.current) return;
    beforeHelp.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setHelp(
      panel || tool || (document.querySelector(".mark-search") ? "search" : ""),
    );
  }
  const [panel, panelSet] = useState("");
  const [focus, setFocus] = useState(() => localStorage.getItem("focus") === "on");
  const [typewriter, setTypewriter] = useState(() => localStorage.getItem("typewriter") === "on");
  const [css, setCss] = useState(() => localStorage.getItem("customTheme") ?? "");
  function theme(next: string) {
    if (next) localStorage.setItem("customTheme", next);
    else localStorage.removeItem("customTheme");
    setCss(next);
  }
  const [query, querySet] = useState(""),
    [hits, results] = useState<string[]>([]);
  useEffect(
    () =>
      window.mark3.index((list, dirs) => {
        setFolders(dirs);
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
  const proofPreferences = useProofPreferences(tab);
  const [recents, setRecents] = useState<Awaited<ReturnType<typeof window.mark3.recents>>>([]);
  useEffect(() => {
    if (tab) window.mark3.visit(tab.key);
  }, [tab]);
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
  const [linked, setLinked] = useState(() => localStorage.getItem("syncScroll") === "on");
  const reading = useReading();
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
  function assist(next: "goto" | "check" | "suggest") {
    if (!tab) return;
    if (mode === "read") switchMode("edit");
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
  const tree = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const selector = filter ? "details" : "details:has(.file-item.selected)";
    tree.current?.querySelectorAll<HTMLDetailsElement>(selector).forEach(folder => {
      folder.open = true;
    });
  }, [active, filter]);
  const [dark, setDark] = useState(() => localStorage.getItem("dark") === "on");
  useEffect(() => {
    localStorage.setItem("dark", dark ? "on" : "off");
    localStorage.setItem("focus", focus ? "on" : "off");
    localStorage.setItem("typewriter", typewriter ? "on" : "off");
  }, [dark, focus, typewriter]);
  const [outline, setOutline] = useState<HTMLElement[]>([]);
  const article = useRef<HTMLElement>(null);
  const [formulaPosition, setFormulaPosition] = useState<number>();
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
        ui("Senza titolo ") + ++serial.current + ".md",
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
  function choose(single: boolean, recent?: (typeof recents)[number], external = false) {
    void run(async () => {
      const request = external ? await window.mark3.takeFile() : undefined;
      const target = request ?? recent;
      const existing = tabs.find((doc) => doc.key === target?.key);
      if (existing) {
        setTab(existing);
        return;
      }
      if (target?.id) return show(target.id);
      const next = external ? request?.library : await window.mark3.choose(single, recent?.path);
      if (!next || !(await release(tabs))) return;
      await window.mark3.activate();
      setTurns([]);
      setMcp(undefined);
      index([]);
      setFolders([]);
      setLib(next);
      querySet("");
      setFilter("");
      setTabs([]);
      setTab(undefined);
      if (next.initial) await show(next.initial, "", true);
    });
  }
  const [fileRequests, setFileRequests] = useState(0);
  useEffect(() => window.mark3.listenFiles(() => setFileRequests(n => n + 1)), []);
  useEffect(() => {
    if (!fileRequests || busy || lock.current || panel || help !== undefined) return;
    setFileRequests(n => n - 1);
    choose(true, undefined, true);
  }, [fileRequests, busy, panel, help]);
  React.useLayoutEffect(() =>
    window.mark3.mcpListen(async (cmd) => {
      if (!lib || !mcp) throw Error(ui("Sessione MCP non attiva"));
      if (lock.current || (panel && panel !== "MCP"))
        throw Error(ui("Mark3 occupato, riprova"));
      if (
        !mcp.write &&
        ["mark3_edit", "mark3_save", "mark3_create", "mark3_formula", "mark3_reading"].includes(cmd.tool)
      )
        throw Error(ui("Sola lettura"));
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
              ui("Creazione non riuscita. Verifica cartella, nome e file già presenti."),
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
          reading,
          { dark, custom: !!css },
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
            (panel === "Mermaid" || panel === "Formula" || panel === "AI") &&
            !window.confirm(
              ui("Chiudere Mark3 e scartare eventuali proposte non applicate?"),
            )
          )
            return;
          if (await release(tabs)) window.mark3.exit();
        }),
    );
    function shortcut(e: KeyboardEvent) {
      if (e.key === "F1" && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) {
          if (help !== undefined) setHelp(undefined);
          else openHelp();
        }
        return;
      }
      if (help !== undefined) {
        if (
          e.key === "Escape" ||
          ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f")
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (e.key === "Escape") setHelp(undefined);
          else
            document
              .querySelector<HTMLInputElement>("dialog.help input")
              ?.select();
        }
        return;
      }
      if (e.key === "Escape" && e.shiftKey) {
        theme("");
        return;
      }
      if (panel === "Mermaid" || panel === "Formula" || panel === "AI") return;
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
    else setError(ui("Sezione non trovata · ") + hash);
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
    el.innerHTML = markup(body, true);
    setOutline(
      Array.from(el.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6")),
    );
    void enrich(el, active, tab?.key);
    if (anchor.current) jump(anchor.current);
    anchor.current = "";
  }, [tab, body, active]);
  useEffect(() => {
    if (linked && mode === "split" && tab && article.current)
      return syncScroll(tab.view, article.current);
  }, [linked, mode, tab, body, active]);
  function editSourceFormula(e: React.MouseEvent) {
    if (!tab || mode !== "edit" || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const view = tab.view;
    if (!view.contentDOM.contains(e.target as Node)) return;
    const { clientX: x, clientY: y } = e;
    const pos = view.posAtCoords({ x, y });
    if (pos === null) return;
    // CodeMirror returns a caret boundary. Check the actual glyph on either
    // side so clicks on adjacent punctuation or beyond the line stay native.
    const hit = [pos, pos - 1].find(offset => {
      if (offset < 0 || offset >= view.state.doc.length) return false;
      const rect = view.coordsForChar(offset);
      return rect && x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
    });
    if (hit === undefined) return;
    const item = formulaItems(view.state.doc).find(f => f.from <= hit && hit < f.to);
    if (!item) return;
    e.preventDefault();
    view.contentDOM.blur();
    setFormulaPosition(item.from);
    panelSet("Formula");
  }
  function editPreviewFormula(e: React.MouseEvent) {
    const node = (e.target as Element).closest<HTMLElement>(".formula");
    const root = node?.closest<HTMLElement>("article, .live-block");
    if (!tab || !node || !root) return;
    e.preventDefault();
    if (root === article.current && body !== tab.text) {
      setError(ui("Anteprima in aggiornamento. Ripeti il doppio clic."));
      return;
    }
    const position = previewFormula(tab, node, root);
    if (position === undefined) {
      setError(ui("Formula non identificata. Aprila dal testo in modalità Modifica."));
      return;
    }
    setFormulaPosition(position);
    panelSet("Formula");
  }
  function follow(e: React.MouseEvent) {
    const target = e.target as HTMLElement;
    if (target.closest(".formula")) {
      e.preventDefault();
      return;
    }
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
        throw Error(ui("Collegamento non disponibile o ambiguo · ") + href);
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
  function openPassage(hit: Hit) {
    panelSet("");
    void run(async () => {
      if (!lib?.files.includes(hit.id))
        throw Error(ui("Documento non disponibile. Aggiorna il repository."));
      let doc = tabs.find((t) => t.id === hit.id);
      if (!doc) {
        const key = crypto.randomUUID();
        const text = await window.mark3.read(hit.id, key);
        doc = new DocumentTab(
          key,
          hit.id.split("/").pop()!,
          text,
          hit.id,
          refresh,
          setError,
        );
        add(doc);
      } else setTab(doc);
      doc.mode = "edit";
      refresh();
      if (doc.text.slice(hit.start, hit.end) !== hit.text)
        throw Error(
          ui("Il documento è cambiato. Salva e aggiorna gli embedding prima di cercare di nuovo."),
        );
      doc.view.dispatch({
        selection: { anchor: hit.start, head: hit.end },
        scrollIntoView: true,
      });
      requestAnimationFrame(() => doc.view.focus());
    });
  }
  const visible =
    lib?.files.filter((f) => f.toLowerCase().includes(filter.toLowerCase())) ??
    [];
  return (
    <div inert={busy} className={dark ? "app dark" : "app"}>
      <style>{css}</style>
      {help !== undefined && (
        <Help context={help} close={() => setHelp(undefined)} />
      )}

      {panel === "Vettori" && lib ? (
        <Vectors
          active={active}
          library={lib.name}
          turns={turns}
          setTurns={setTurns}
          close={() => panelSet("")}
          open={openPassage}
        />
      ) : panel === "AI" && tab ? (
        <AI tab={tab} fix={fix} close={() => panelSet("")} />
      ) : panel === "MCP" ? (
        <McpPanel
          status={mcp}
          set={setMcp}
          close={() => panelSet("")}
          library={lib}
        />
      ) : panel === "Formula" && tab ? (
        <Formula tab={tab} dark={dark} position={formulaPosition} close={() => {
          setFormulaPosition(undefined);
          panelSet("");
          requestAnimationFrame(() => {
            if (tab.mode !== "read") tab.view.focus();
            else document.querySelector<HTMLElement>('.tools [aria-label="Formula"]')?.focus();
          });
        }} />
      ) : panel === "Mermaid" && tab ? (
        <Diagram tab={tab} close={() => panelSet("")} />
      ) : (
        panel && (
          <Panel
            panel={panel}
            updates={updates}
            installUpdate={installUpdate}
            proofPreferences={proofPreferences}
            startWithProof={tool === "proof"}
            appearance={
              <>
                <h3>{ui("Aspetto")}</h3>
                <label>
                  <input type="checkbox" checked={dark} onChange={() => setDark(!dark)} />
                  {ui("Tema scuro")}
                </label>
                <h3>Editor</h3>
                <label>
                  <input type="checkbox" checked={numbers} onChange={() => setNumbers(!numbers)} />
                  {ui("Numeri di riga")}
                </label>
                <label>
                  <input type="checkbox" checked={focus} onChange={() => setFocus(!focus)} />
                  Focus
                </label>
                <label>
                  <input type="checkbox" checked={typewriter} onChange={() => setTypewriter(!typewriter)} />
                  {ui("Macchina da scrivere")}
                </label>
                <h3>{ui("Opzioni di lettura")}</h3>
                {reading.controls}
              </>
            }
            tab={tab}
            entries={entries}
            files={lib?.files ?? []}
            tabs={tabs}
            showHistory={() => panelSet("Storico file")}
            close={() => panelSet("")}
            open={navigate}
            reset={reset}
            theme={theme}
            hasCustomTheme={!!css}
          />
        )
      )}
      <header inert={!!panel}>
        <strong>
          <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
            <use href="#mark3-logo" />
          </svg>
          Mark3
        </strong>
        <button
          className="primary"
          onClick={() => choose(false)}
          aria-label={ui("Apri repository")}
          title={ui("Apri repository · Ctrl+Maiusc+O")}
        >
          <FolderOpen />
          <span>{ui("Apri repository")}</span>
        </button>
        <button
          onClick={() => choose(true)}
          aria-label={ui("Apri file")}
          title={ui("Apri file · Ctrl+O")}
        >
          <FileText />
          <span>{ui("Apri file")}</span>
        </button>
        <button popoverTarget="recents" aria-label={ui("Recenti")} title={ui("Recenti")}>
          <Clock3 />
          <span>{ui("Recenti")}</span>
        </button>
        <button onClick={create} aria-label={ui("Nuovo")} title={ui("Nuovo · Ctrl+N")}>
          <FilePlus2 />
          <span>{ui("Nuovo")}</span>
        </button>
        <button
          disabled={!tab}
          onClick={() =>
            tab &&
            void run(async () => {
              await save(tab);
            })
          }

          aria-label={ui("Salva")}
          title={ui("Salva · Ctrl+S")}
        >
          <Save />
          <span>{ui("Salva")}</span>
        </button>
        <button
          disabled={!tab}
          onClick={() =>
            tab &&
            void run(async () => {
              await save(tab, true);
            })
          }

          aria-label={ui("Salva con nome")}
          title={ui("Salva con nome · Ctrl+Maiusc+S")}
        >
          <SaveAll />
          <span>{ui("Salva con nome")}</span>
        </button>
        <span className="grow" />
        <button
          aria-pressed={!!mcp}
          className={mcp ? "selected" : ""}
          onClick={() => panelSet("MCP")}
        >
          <Waypoints />{" "}
          <span>
            {mcp ? (mcp.write ? ui("MCP · Scrittura") : ui("MCP · Lettura")) : "MCP"}
          </span>
        </button>
        <button
          onClick={() => panelSet("Esporta")}
          disabled={!tab && !lib}
          aria-label={ui("Esporta")}
          title={ui("Esporta")}
        >
          <ArrowUpFromLine />
          <span>{ui("Esporta")}</span>
        </button>
        <button
          className={updates?.release ? "update-available" : undefined}
          title={updates?.release ? ui("Aggiornamento disponibile · ") + updates.release.version : ui("Impostazioni")}
          aria-label={ui("Impostazioni")}
          onClick={() => panelSet("Impostazioni")}
        >
          <Settings />
        </button>
        <button
          className="help-trigger"
          title={ui("Guida e scorciatoie · F1")}
          aria-label={ui("Guida")}
          aria-keyshortcuts="F1"
          onClick={openHelp}
        >
          <CircleHelp />
          <span>{ui("Guida")}</span>
        </button>
        <button
          title={dark ? ui("Tema chiaro") : ui("Tema scuro")}
          onClick={() => setDark(!dark)}
        >
          {dark ? <Sun /> : <Moon />}
          <span>{dark ? ui("Tema chiaro") : ui("Tema scuro")}</span>
        </button>
      </header>
      <div id="recents" popover="auto" inert={!!panel}
        onBeforeToggle={(event) => {
          if (event.newState === "open")
            void window.mark3.recents().then(setRecents).catch((e) => setError(String(e)));
        }}>
        {[false, true].map((single) => {
          const items = recents.filter((item) => item.single === single);
          return (
            <div key={String(single)}>
              <h3>{single ? ui("File recenti") : ui("Repository recenti")}</h3>
              {!items.length && <p>{single ? ui("Nessun file recente") : ui("Nessun repository recente")}</p>}
              {items.map((item) => (
                <div className="recent-row" key={item.path}>
                  <button title={item.path} onClick={(event) => {
                    event.currentTarget.closest<HTMLElement>("#recents")?.hidePopover();
                    choose(single, item);
                  }}>
                    {single ? <FileText /> : <FolderOpen />}
                    <span>{item.name}<small>{item.path}</small></span>
                  </button>
                  <button title={ui("Rimuovi dai recenti")} aria-label={ui("Rimuovi dai recenti ") + item.name}
                    onClick={() => void run(async () => {
                      await window.mark3.removeRecent(single, item.path);
                      setRecents(await window.mark3.recents());
                    })}>
                    <X />
                  </button>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <aside inert={!!panel}>
        <div className="menu">
          {Object.entries({
            Grafo: Network,
            Organizza: FolderTree,
            Git: GitBranch,
          }).map(([label, Icon]) => (
            <button key={label} onClick={() => panelSet(label)}>
              <Icon />
              {ui(label)}
            </button>
          ))}
        </div>
        <label>Repository</label>
        {lib && (
          <>
            <div className="repo-name">
              <b title={lib.name}>{lib.name}</b>
              <button
                onClick={() => window.mark3.refresh()}
                aria-label={ui("Aggiorna indice")}
                title={ui("Aggiorna indice")}
              >
                <RefreshCw />
                <span>{ui("Aggiorna indice")}</span>
              </button>
            </div>
            <div className="field-icon">
              <Search />
              <input
                placeholder={ui("Cerca testo, tag:, path:…")}
                value={query}
                onChange={(e) => querySet(e.target.value)}
              />
            </div>
            <button
              className="vector-trigger"
              onClick={() => panelSet("Vettori")}
            >
              <Database />
              {ui("Ricerca vettoriale")}
            </button>
            {query && (
              <div className="hits">
                {hits.length} {ui("risultati")}
                {hits.map((id) => (
                  <button key={id} onClick={() => navigate(id)}>
                    {id}
                  </button>
                ))}
              </div>
            )}
            <div className="field-icon">
              <ListFilter />
              <input
                placeholder={ui("Filtra percorsi…")}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
            <div ref={tree}>
              <Tree
                files={visible}
                ignored={ignored}
                modified={modified}
                untracked={untracked}
                active={active}
                open={(id) => void run(() => show(id))}
              />
            </div>
            {!visible.length && ui("Nessun documento")}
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
                  <FileText />
                  {doc.dirty ? "● " : ""}
                  {doc.name}
                </button>
                <button
                  aria-label={ui("Chiudi ") + (doc.id ?? doc.name)}
                  onClick={() => close(doc)}
                >
                  <X />
                </button>
              </div>
            ))}
          </div>
        )}
        {tab && (
          <div className="tools">
            <div className="modes" role="group" aria-label={ui("Visualizzazione")}>
              <button
                aria-pressed={mode === "read"}
                onClick={() => switchMode("read")}
                aria-label={ui("Lettura")}
                title={ui("Lettura · Ctrl+E")}
              >
                <BookOpen />
                <span>{ui("Lettura")}</span>
              </button>
              <button
                aria-pressed={mode === "edit"}
                onClick={() => switchMode("edit")}
                aria-label={ui("Modifica")}
                title={ui("Modifica · Ctrl+E")}
              >
                <PenLine />
                <span>{ui("Modifica")}</span>
              </button>
              <button
                aria-pressed={mode === "split"}
                onClick={() => switchMode("split")}
                aria-label={ui("Affianca")}
                title={ui("Affianca · Ctrl+P")}
              >
                <Columns2 />
                <span>{ui("Affianca")}</span>
              </button>
              <button
                aria-pressed={mode === "live"}
                onClick={() => switchMode("live")}
                aria-label="Live"
                title="Live"
              >
                <ScanEye />
                <span>Live</span>
              </button>
            </div>
            {mode === "split" && (
              <button
                aria-label={ui("Sincronizza scorrimento")}
                aria-pressed={linked}
                title={linked ? ui("Scorri separatamente") : ui("Sincronizza scorrimento")}
                onClick={() => {
                  localStorage.setItem("syncScroll", linked ? "off" : "on");
                  setLinked(!linked);
                }}
              >
                <Link2 />
                <span>{ui("Sincronizza")}</span>
              </button>
            )}
            <span className="tool-rule" />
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
              aria-label={ui("Immagine")}
              title={ui("Immagine")}
            >
              <Image />
              <span>{ui("Immagine")}</span>
            </button>
            <button
              onClick={() => panelSet("Formula")}
              aria-label="Formula"
              title={ui("Formula matematica")}
            >
              <Sigma />
              <span>Formula</span>
            </button>
            <button
              onClick={() => panelSet("Mermaid")}
              aria-label="Mermaid"
              title="Mermaid"
            >
              <Workflow />
              <span>Mermaid</span>
            </button>
            <button
              className="ask-ai"
              onClick={() => ai()}
              aria-label={ui("Assistente IA")}
              title={ui("Assistente IA")}
            >
              <Sparkles />
              <span>{ui("Assistente IA")}</span>
            </button>
            <button
              aria-pressed={tool === "proof"}
              onClick={() => (tool === "proof" ? setTool("") : proof())}
              aria-label={ui("Correttore")}
              title={ui("Correttore · F7")}
            >
              <SpellCheck />
              <span>{ui("Correttore")}</span>
            </button>
            <button
              onClick={search}
              aria-label={ui("Cerca e sostituisci")}
              title={ui("Cerca e sostituisci · Ctrl+F")}
            >
              <Search />
              <span>{ui("Cerca e sostituisci")}</span>
            </button>
          </div>
        )}
        {tab && mode !== "read" && (
          <Proof
            key={tab.key}
            prefs={proofPreferences}
            settings={() => panelSet("Impostazioni")}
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
            {ui("Bozza recuperata · Salva con nome per conservarla.")}
          </div>
        )}
        {error && (
          <button role="alert" onClick={() => setError("")}>
            {error} ×
          </button>
        )}
        <div className={"workspace " + mode + (numbers ? "" : " hide-numbers")}
          onDoubleClickCapture={editPreviewFormula}>
          {tab && <div ref={editor} className="source" onDoubleClickCapture={editSourceFormula} />}
          {mode === "split" && <Divider pane="source" />}
          <section key={tab?.key}>
            {tab ? (
              <article ref={article} style={reading.style} onClick={follow} key={active} />
            ) : (
              <div className="welcome">
                <FolderOpen className="welcome-icon" />
                <label>Mark3 / {updates?.current}</label>
                <h1>
                  {lib ? ui("Seleziona un documento") : ui("La tua libreria Markdown")}
                </h1>
                <p>
                  {lib
                    ? ui("Usa il pannello laterale o apri un altro repository.")
                    : ui("Trascina qui un file o una cartella per vedere i documenti Markdown anche nelle sottocartelle.")}
                </p>
                <div className="welcome-actions">
                  <button className="primary" onClick={() => choose(true)}>
                    <FileText />
                    {ui("Apri file")}
                  </button>
                  <button onClick={() => choose(false)}>
                    <FolderOpen />
                    {ui("Apri repository")}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
      <Divider pane="outline" inert={!!panel} />
      <aside inert={!!panel}>
        {tab && (
          <button
            className="history-action"
            onClick={() => panelSet("Storico file")}
            title={ui("Git · Cronologia, blame e confronto")}
          >
            <History />
            {ui("Storico file")}
          </button>
        )}
        {tab && (
          <div className="editor-actions">
            <label>Editor</label>
            <button onClick={() => assist("goto")} title="Ctrl+G">
              <CornerDownRight />
              {ui("Vai alla riga…")}
            </button>
            <button
              aria-label={ui("Verifica Markdown")}
              aria-pressed={tool === "check"}
              onClick={() => assist("check")}
              title={ui("Ctrl+Maiusc+M")}
            >
              <FileCheck2 />
              {ui("Verifica Markdown")}
            </button>
            <button onClick={() => assist("suggest")} title={ui("Ctrl+Spazio")}>
              <Lightbulb />
              {ui("Suggerimenti")}
            </button>
          </div>
        )}
        <label>{ui("Struttura")}</label>
        {contents}
        {entry && (
          <>
            <label>{ui("In uscita")}</label>
            {entry.links.map((id) => (
              <button key={id} onClick={() => navigate(id)}>
                <Link2 />
                <span>{id}</span>
              </button>
            ))}
            <label>{ui("In entrata")}</label>
            {incoming.map((e) => (
              <button key={e.id} onClick={() => navigate(e.id)}>
                <Link2 />
                <span>{e.id}</span>
              </button>
            ))}
            {!!entry.broken.length && (
              <p className="problem">
                {ui("Da verificare ·")} {entry.broken.join(", ")}
              </p>
            )}
          </>
        )}
      </aside>
      <footer>
        {busy ? ui("Caricamento…") : (lib?.files.length ?? 0) + ui(" documenti")}
        <span className="grow">{active || tab?.name}</span>
        {tab && mode !== "read" && (
          <Position tab={tab} open={() => assist("goto")} />
        )}
        {tab?.dirty ? ui("Modifiche non salvate · ") : ""}UTF-8
      </footer>
    </div>
  );
}
document.documentElement.lang = language;
createRoot(document.getElementById("root")!).render(<App />);
