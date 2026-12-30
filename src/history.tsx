import { ui, language } from "./locale";
import React, { useEffect, useMemo, useState } from "react";
import { diffLines } from "diff";
import type { Revision, Attribution } from "../desktop/fileHistory";
import type { DocumentTab } from "./editor";
import "./history.css";

const date = (value: string) =>
  value
    ? new Date(value).toLocaleDateString(language, {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";
const short = (sha: string) => sha.slice(0, 8);
const message = (e: unknown) =>
  String(e).split("Error: ").pop() || ui("Errore Git");
function lines(text: string) {
  if (!text) return [];
  const result = text.split("\n");
  if (text.endsWith("\n")) result.pop();
  return result;
}
type Row = {
  a?: number;
  b?: number;
  left?: string;
  right?: string;
  changed: boolean;
};
function compare(left: string, right: string) {
  const chunks = diffLines(left, right, { timeout: 1500 });
  if (!chunks) return null;
  const rows: Row[] = [];
  let a = 1,
    b = 1,
    added = 0,
    removed = 0;
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i],
      part = lines(c.value);
    if (!c.added && !c.removed) {
      for (const text of part)
        rows.push({ a: a++, b: b++, left: text, right: text, changed: false });
      continue;
    }
    const old = c.removed ? part : [];
    const next = c.added
      ? part
      : chunks[i + 1]?.added
        ? lines(chunks[++i].value)
        : [];
    removed += old.length;
    added += next.length;
    for (let j = 0; j < Math.max(old.length, next.length); j++)
      rows.push({
        a: j < old.length ? a++ : undefined,
        b: j < next.length ? b++ : undefined,
        left: old[j],
        right: next[j],
        changed: true,
      });
  }
  return { rows, added, removed };
}
function Comparison({ left, right }: { left: string; right: string }) {
  const result = useMemo(() => compare(left, right), [left, right]);
  const [only, filter] = useState(false);
  const [limit, more] = useState(1000);
  if (!result)
    return <p>{ui("Confronto troppo complesso. Prova due revisioni più vicine.")}</p>;
  const { added, removed, rows } = result;
  if (!added && !removed) return <p>{ui("Le due versioni sono identiche.")}</p>;
  const visible = only ? rows.filter((row) => row.changed) : rows;
  return (
    <>
      <div className="bar totals">
        <span>
          +{added} {ui("aggiunte · −")}{removed} {ui("rimosse")}
        </span>
        <label>
          <input
            type="checkbox"
            checked={only}
            onChange={() => filter(!only)}
          />
          {ui("Solo modifiche")}
        </label>
      </div>
      {left.endsWith("\n") !== right.endsWith("\n") && (
        <small>
          {ui("Fine riga finale")} {right.endsWith("\n") ? "aggiunta" : "rimossa"}
        </small>
      )}
      <div className="revision-lines">
        {visible.slice(0, limit).map((r) => (
          <div key={r.a + "-" + r.b} className="comparison">
            <div className={r.changed && r.a ? "removed" : ""}>
              <span>{r.a}</span>
              <code>{r.left}</code>
            </div>
            <div className={r.changed && r.b ? "added" : ""}>
              <span>{r.b}</span>
              <code>{r.right}</code>
            </div>
          </div>
        ))}
        {visible.length > limit && (
          <button onClick={() => more(limit + 1000)}>{ui("Mostra altre righe")}</button>
        )}
      </div>
    </>
  );
}

type Mode = "Storico" | "Blame" | "Confronta";
type Data = {
  text?: string;
  left?: string;
  rows?: Attribution[];
  error?: string;
};
function Revisions({ doc, list }: { doc: DocumentTab; list: Revision[] }) {
  const [mode, setMode] = useState<Mode>("Storico");
  const [from, setFrom] = useState(list[0].sha);
  const [to, setTo] = useState("");
  const [limit, more] = useState(1000);
  const [data, setData] = useState<Data>({});
  const [filter, setFilter] = useState("");
  const hashes = useMemo(() => new Set(list.map((r) => r.sha)), [list]);
  const index = list.findIndex((r) => r.sha === to);
  const selected = list[index];
  const current = doc.dirty
    ? ui("Editor · modifiche non salvate")
    : ui("Editor · versione aperta");
  useEffect(() => {
    let valid = true;
    const load = (sha: string) =>
      sha ? window.mark3.fileVersion(doc.key, sha) : Promise.resolve(doc.text);
    async function read(): Promise<Data> {
      if (mode === "Blame")
        return {
          rows: await window.mark3.fileBlame(doc.key, to, to ? "" : doc.text),
        };
      if (mode === "Storico") return { text: await load(to) };
      const [left, text] = await Promise.all([load(from), load(to)]);
      return { left, text };
    }
    setData({});
    more(1000);
    read()
      .then((result) => {
        if (valid) setData(result);
      })
      .catch((e) => {
        if (valid) setData({ error: message(e) });
      });
    return () => {
      valid = false;
    };
  }, [mode, to, from, doc]);
  function selectMode(next: Mode) {
    if (next === "Confronta" && mode !== "Confronta") {
      if (index === list.length - 1) {
        setFrom(to);
        setTo(list[index - 1]?.sha ?? "");
      } else setFrom(list[index + 1].sha);
    }
    setMode(next);
  }
  function options() {
    return (
      <>
        <option value="">{current}</option>
        {list.map((r) => (
          <option key={r.sha} value={r.sha}>
            {short(r.sha)} · {r.subject} · {r.author}
          </option>
        ))}
      </>
    );
  }
  return (
    <div className="revision-layout">
      <div className="revision-list">
        <input
          aria-label={ui("Filtra commit")}
          placeholder={ui("Messaggio, autore, hash…")}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button aria-pressed={!to} onClick={() => setTo("")}>
          {current}
        </button>
        {list
          .filter((r) =>
            [r.author, r.sha, r.subject, r.path]
              .join(" ")
              .toLowerCase()
              .includes(filter.toLowerCase()),
          )
          .map((r) => (
            <button
              key={r.sha}
              aria-pressed={to === r.sha}
              onClick={() => setTo(r.sha)}
              title={r.sha}
            >
              <strong>{r.subject || ui("Senza messaggio")}</strong>
              <small>
                {r.author} · {date(r.date)}
              </small>
              <small>
                {short(r.sha)} · {r.path}
              </small>
            </button>
          ))}
      </div>
      <div className="revision-body">
        <div className="revision-modes">
          {(["Storico", "Blame", "Confronta"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => selectMode(m)}
            >
              {ui(m)}
            </button>
          ))}
        </div>
        {mode === "Confronta" ? (
          <div className="revision-pair">
            <select
              aria-label={ui("Versione iniziale")}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            >
              {options()}
            </select>
            <button
              title={ui("Scambia versioni")}
              aria-label={ui("Scambia versioni")}
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
            >
              ⇄
            </button>
            <select
              aria-label={ui("Versione finale")}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            >
              {options()}
            </select>
          </div>
        ) : (
          <p className="revision-caption">
            {selected
              ? selected.subject +
                " · " +
                selected.author +
                " · " +
                date(selected.date) +
                " · " +
                short(selected.sha)
              : current}
          </p>
        )}
        {data.error ? (
          <p role="alert">{data.error}</p>
        ) : data.rows ? (
          <div className="revision-lines">
            {!data.rows.length && <p>{ui("File vuoto")}</p>}
            {data.rows.slice(0, limit).map((row, i) => (
              <div key={i} className="attribution">
                <button
                  disabled={!row.sha || !hashes.has(row.sha)}
                  title={row.sha + " " + row.subject}
                  onClick={() => {
                    setTo(row.sha);
                    setMode("Storico");
                  }}
                >
                  {row.author}
                  <small>
                    {short(row.sha)} {date(row.date)}
                  </small>
                </button>
                <span>{i + 1}</span>
                <code>{row.text}</code>
              </div>
            ))}
            {data.rows.length > limit && (
              <button onClick={() => more(limit + 1000)}>
                {ui("Mostra altre righe")}
              </button>
            )}
          </div>
        ) : data.text === undefined ? (
          <p>{ui("Caricamento…")}</p>
        ) : data.left !== undefined ? (
          <Comparison left={data.left} right={data.text} />
        ) : (
          <pre className="revision-lines">{data.text || ui("File vuoto")}</pre>
        )}
      </div>
    </div>
  );
}
export function FileHistory({ doc }: { doc: DocumentTab }) {
  const [history, set] = useState<{ path: string; revisions: Revision[] }>();
  const [error, fail] = useState("");
  const [count, reload] = useState(0);
  useEffect(() => {
    let valid = true;
    set(undefined);
    fail("");
    window.mark3
      .fileHistory(doc.key)
      .then((h) => {
        if (valid) set(h);
      })
      .catch((e) => {
        if (valid) fail(message(e));
      });
    return () => {
      valid = false;
    };
  }, [doc, count]);
  return (
    <div className="git-history">
      <div className="bar">
        <strong>{history?.path ?? doc.name}</strong>
        {history && <span>{history.revisions.length} commit</span>}
        <button onClick={() => reload(count + 1)}>{ui("Aggiorna storico")}</button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : history ? (
        <Revisions doc={doc} list={history.revisions} />
      ) : (
        <p>{ui("Ricerca delle revisioni…")}</p>
      )}
    </div>
  );
}
