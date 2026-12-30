import { ui } from "./locale";
import React, { useEffect, useState } from "react";
import { EditorView } from "@codemirror/view";
import { setDiagnostics } from "@codemirror/lint";
import { foldedRanges, unfoldEffect } from "@codemirror/language";
import type { DocumentTab } from "./editor";
import type { Finding } from "./markdown.worker";

function jump(view: EditorView, line: number, column = 1) {
  const dest = view.state.doc.line(line);
  const anchor = Math.min(dest.to, dest.from + column - 1);
  const effects = [EditorView.scrollIntoView(anchor, { y: "center" })];
  foldedRanges(view.state).between(anchor, anchor, (from, to) => {
    effects.push(unfoldEffect.of({ from, to }));
  });
  view.dispatch({ selection: { anchor }, effects });
  view.focus();
}
export function GoTo({ tab, close }: { tab: DocumentTab; close: () => void }) {
  const { view } = tab;
  const [value, setValue] = useState(
    String(view.state.doc.lineAt(view.state.selection.main.head).number),
  );
  const [error, setError] = useState("");
  return (
    <form
      className="goto"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          close();
          view.focus();
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const [line, column = 1] = value.trim().split(":").map(Number);
        const doc = view.state.doc;
        if (!/^\d+(:\d+)?$/.test(value.trim()) || !line || line > doc.lines) {
          setError(ui("Inserisci una riga da 1 a ") + doc.lines);
          return;
        }
        if (!column || column > doc.line(line).length + 1) {
          setError(ui("Colonna non valida per questa riga"));
          return;
        }
        close();
        jump(view, line, column);
      }}
    >
      <label htmlFor="goto">{ui("Vai alla riga · 1–")}{view.state.doc.lines}</label>
      <input
        id="goto"
        autoFocus
        autoComplete="off"
        placeholder={ui("Riga:colonna")}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setValue(e.target.value);
          setError("");
        }}
      />
      <button type="submit" className="primary">
        {ui("Vai")}
      </button>
      <button
        type="button"
        onClick={() => {
          close();
          view.focus();
        }}
      >
        {ui("Annulla")}
      </button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}

export function MarkdownCheck({
  tab,
  close,
  fix,
}: {
  fix: (f: import("./ai").Fix) => void;
  tab: DocumentTab;
  close: () => void;
}) {
  const [issues, setIssues] = useState<Finding[]>();
  const [error, fail] = useState("");
  const [limit, show] = useState(100);
  const { text, view } = tab;
  useEffect(() => {
    setIssues(undefined);
    fail("");
    show(100);
    let worker: Worker | undefined;
    const timeout = setTimeout(() => {
      try {
        worker = new Worker(new URL("./markdown.worker.ts", import.meta.url), {
          name: "markdown-" + window.mark3.language,
          type: "module",
        });
        worker.onerror = () =>
          fail(ui("Impossibile avviare il controllo Markdown."));
        worker.onmessage = ({
          data,
        }: {
          data: { issues: Finding[]; error?: string };
        }) => {
          if (data.error) {
            fail(data.error);
            return;
          }
          if (tab.text !== text) return;
          setIssues(data.issues);
          const { state } = view;
          view.dispatch(
            setDiagnostics(
              state,
              data.issues.map((issue) => {
                const line = state.doc.line(issue.line);
                const from = Math.min(line.to, line.from + issue.column - 1);
                return {
                  from,
                  to: Math.min(line.to, from + issue.length),
                  severity: issue.severity,
                  message: issue.message,
                  source: issue.code,
                };
              }),
            ),
          );
        };
        worker.postMessage(text);
      } catch (e) {
        fail(String(e));
      }
    }, 300);
    return () => {
      clearTimeout(timeout);
      worker?.terminate();
      if (!tab.disposed) view.dispatch(setDiagnostics(view.state, []));
    };
  }, [text, view, tab]);
  return (
    <div className="md-check">
      <div className="bar">
        <strong role="status">
          {error ||
            (!issues
              ? ui("Controllo Markdown…")
              : issues.length
                ? ui("Segnalazioni Markdown · ") + issues.length
                : ui("Nessun problema Markdown rilevato"))}
        </strong>
        <button
          onClick={() => {
            close();
            view.focus();
          }}
          aria-label={ui("Chiudi verifica")}
        >
          ×
        </button>
      </div>
      {issues?.slice(0, limit).map((issue, i) => (
        <div className="finding-row" key={i}>
          <button
            className={"finding " + issue.severity}
            onClick={() => jump(view, issue.line, issue.column)}
          >
            <b>{ui("Riga")} {issue.line}</b> {issue.message} <small>{issue.code}</small>
          </button>
          <button
            title={ui("Suggerisci correzione con IA")}
            onClick={() => {
              if (tab.text !== text) return;
              const doc = view.state.doc;
              fix({
                from: doc.line(Math.max(1, issue.line - 1)).from,
                to: doc.line(Math.min(doc.lines, issue.line + 1)).to,
                reason:
                  issue.code +
                  " · " +
                  issue.message +
                  ui(" alla riga ") +
                  (issue.line === 1 ? 1 : 2) +
                  ui(" del passaggio."),
              });
            }}
          >
            {ui("Correggi con IA")}
          </button>
        </div>
      ))}
      {issues && issues.length > limit && (
        <button onClick={() => show(limit + 100)}>{ui("Altre segnalazioni")}</button>
      )}
    </div>
  );
}
export function Position({
  tab,
  open,
}: {
  tab: DocumentTab;
  open: () => void;
}) {
  const [pos, show] = useState("");
  useEffect(() => {
    const read = () => {
      const { doc, selection } = tab.view.state;
      const line = doc.lineAt(selection.main.head);
      show(
        ui("Riga ") +
          line.number +
          " / " +
          doc.lines +
          " · Col " +
          (selection.main.head - line.from + 1),
      );
    };
    read();
    tab.onPosition = read;
    return () => {
      tab.onPosition = undefined;
    };
  }, [tab]);
  return (
    <button title={ui("Vai alla riga (Ctrl+G)")} onClick={open}>
      {pos}
    </button>
  );
}
