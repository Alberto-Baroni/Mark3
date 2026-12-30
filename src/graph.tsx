import { ui } from "./locale";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, FileText, Network } from "lucide-react";
import type { Entry } from "../desktop/links";

function documentName(id: string) {
  const split = id.lastIndexOf("/") + 1;
  return <span className="graph-name">
    <strong>{id.slice(split)}</strong>
    {split > 0 && <small>{id.slice(0, split)}</small>}
  </span>;
}

export function indexDocuments(entries: Entry[]) {
  const docs = new Map(entries.map(entry => [entry.id, {
    ...entry, incoming: new Set<string>(), outgoing: new Set<string>(),
  }]));
  for (const doc of docs.values()) {
    for (const id of doc.links) {
      const target = docs.get(id);
      if (!target) continue;
      target.incoming.add(doc.id);
      doc.outgoing.add(id);
    }
  }
  return docs;
}

type Props = {
  entries: Entry[];
  active: string;
  open: (id: string) => void;
};

export function Graph({ entries, active, open }: Props) {
  const docs = useMemo(() => indexDocuments(entries), [entries]);
  const [selected, select] = useState(active);
  const [overview, showOverview] = useState(!active);
  const [query, search] = useState("");
  const [brokenOnly, filter] = useState(false);
  const current = docs.get(selected) ?? docs.get(active) ?? docs.values().next().value;
  if (!current) return <p>{ui("Nessun documento nel repository.")}</p>;
  const term = query.trim().toLowerCase();
  const results = entries.filter(e => (!brokenOnly || e.broken.length) && e.id.toLowerCase().includes(term));

  function focusDocument(id: string) {
    select(id);
    showOverview(false);
  }
  function card(id: string) {
    const doc = docs.get(id)!;
    return <button key={id} title={id} onClick={() => focusDocument(id)}>
      {documentName(id)}
      {!!doc.broken.length && <small className="graph-error">{ui("Interrotti ·")} {doc.broken.length}</small>}
      {!doc.incoming.size && !doc.outgoing.size && <small>{ui("Isolato")}</small>}
    </button>;
  }
  function column(title: string, ids: Set<string>) {
    return <div className="graph-column">
      <strong>{title} · {ids.size}</strong>
      <div className="graph-list">{ids.size ? Array.from(ids, card) : ui("Nessun documento")}</div>
    </div>;
  }
  return <>
    <div className="graph-tools">
      <button aria-pressed={!overview} onClick={() => showOverview(false)}>
        <FileText /> {ui("Collegamenti")}
      </button>
      <button aria-pressed={overview} onClick={() => showOverview(true)}>
        <Network /> Repository ({docs.size})
      </button>
      {current.id !== active && docs.has(active) &&
        <button onClick={() => focusDocument(active)}>{ui("Torna al file aperto")}</button>}
    </div>
    {overview ? <>
      <p>{ui("Seleziona un file per esplorare i collegamenti. Usa la rotella per ingrandire e trascina per spostarti.")}</p>
      <div className="graph-overview">
        <div className="graph-column">
          <input type="search" aria-label={ui("Cerca nel grafo")} placeholder={ui("Cerca file o percorso")} value={query}
            onChange={event => search(event.target.value)} />
          <label><input type="checkbox" checked={brokenOnly} onChange={event => filter(event.target.checked)} />
            {ui("Solo con link interrotti")}</label>
          <div className="graph-list">{results.length ? results.map(e => card(e.id)) : ui("Nessun risultato")}</div>
        </div>
        <div>
          <Overview docs={docs} selected={current.id} focus={focusDocument} />
          <small>{ui("Blu · documento Arancio · link interrotti Bordo · selezione")}</small>
        </div>
      </div>
    </> : <>
      <p>{ui("Le frecce indicano la direzione dei link. Seleziona un documento per portarlo al centro.")}</p>
      <div className="graph-flow" key={current.id}>
        {column(ui("Citato da"), current.incoming)}
        <ArrowRight />
        <div className="graph-center">
          {documentName(current.id)}
          <button className="primary" onClick={() => open(current.id)}>{ui("Apri documento")}</button>
          {current.warning && <p>{current.warning}</p>}
          {!!current.broken.length && <details>
            <summary className="graph-error">{ui("Link interrotti ·")} {current.broken.length}</summary>
            <ul>{current.broken.map((link, i) => <li key={i}>{link}</li>)}</ul>
          </details>}
        </div>
        <ArrowRight />
        {column(ui("Rimanda a"), current.outgoing)}
      </div>
    </>}
  </>;
}

function Overview({ docs, selected, focus }: {
  docs: ReturnType<typeof indexDocuments>;
  selected: string;
  focus: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const nodes = useMemo(() => Array.from(docs.values()).filter(
    doc => doc.incoming.size || doc.outgoing.size,
  ), [docs]);
  const isolated = docs.size - nodes.length;
  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    import("cytoscape").then(({ default: cy }) => {
      if (disposed || !ref.current) return;
      const theme = getComputedStyle(ref.current);
      const graph = cy({
        container: ref.current,
        elements: [
          ...nodes.map(doc => ({
            data: { id: doc.id, label: doc.id.split("/").pop() },
            classes: [doc.broken.length && "broken", doc.id === selected && "here"].filter(Boolean).join(" "),
          })),
          ...nodes.flatMap(doc => Array.from(doc.outgoing, target => ({ data: { source: doc.id, target } }))),
        ],
        style: [
          { selector: "node", style: {
            label: "data(label)", "font-size": 13, "min-zoomed-font-size": 10,
            "text-margin-y": -5, color: theme.color, "background-color": "#4278ce",
          } },
          { selector: ".broken", style: { "background-color": "#e47732" } },
          { selector: ".here", style: { "border-width": 4, "border-color": theme.color } },
          { selector: "edge", style: {
            "curve-style": "bezier", "target-arrow-shape": "triangle",
            "line-color": "#8999b2", "target-arrow-color": "#8999b2", width: 2,
          } },
        ],
        layout: { name: "breadthfirst", directed: false, padding: 34, nodeDimensionsIncludeLabels: true },
      });
      graph.on("tap", "node", event => focus(event.target.id()));
      destroy = () => graph.destroy();
    });
    return () => { disposed = true; destroy?.(); };
  }, [nodes, selected]);
  return <>
    {isolated === docs.size ? <p>{ui("Nessun collegamento tra documenti.")}</p> : <div className="graph" ref={ref} />}
    {!!isolated && <p>{ui("File isolati visibili solo in elenco ·")} {isolated}</p>}
  </>;
}
