import { ui } from "./locale";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { setImmediate as pause } from "node:timers/promises";
import { read, scan } from "./repository";
import { normalize } from "./storage";
import type { Session } from "./catalog";

export type Passage = {
  id: string;
  start: number;
  end: number;
  heading: string;
  text: string;
};
export type Hit = Passage & { score: number };
type Embed = (texts: string[]) => Promise<number[][]>;
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");

// Keep source positions in CodeMirror's UTF-16 coordinates, even on long lines.
export function passages(id: string, text: string) {
  const parts: Passage[] = [];
  let heading = "",
    begin = 0,
    marker = "";
  function section(end: number) {
    let start = begin;
    while (start < end) {
      let stop = Math.min(end, start + 1200);
      if (stop < end) {
        const boundary = text.lastIndexOf("\n", stop - 1);
        if (boundary > start + 680) stop = boundary + 1;
        if (/[\uDC00-\uDFFF]/.test(text[stop])) stop--;
      }
      const raw = text.slice(start, stop),
        value = raw.trim();
      if (value) {
        const offset = start + raw.indexOf(value);
        parts.push({
          id,
          start: offset,
          end: offset + value.length,
          heading,
          text: value,
        });
      }
      if (stop === end) break;
      start = stop - 120;
      if (/[\uDC00-\uDFFF]/.test(text[start])) start++;
    }
    begin = end;
  }
  for (const m of text.matchAll(
    /^ {0,3}(#{1,6}[ \t]+[^\n]*|\x60{3,}[^\n]*|~{3,}[^\n]*)/gm,
  )) {
    const line = m[1];
    if (marker) {
      if (
        line.trim().length >= marker.length &&
        line.trim().split(marker[0]).join("") === ""
      )
        marker = "";
    } else if (line.startsWith("#")) {
      section(m.index!);
      heading = line
        .replace(/^#+\s+/, "")
        .trim()
        .slice(0, 160);
    } else marker = line.match(/^\x60+|^~+/)![0];
  }
  section(text.length);
  return parts;
}
function unit(values: number[]) {
  const norm = Math.sqrt(values.reduce((sum, n) => sum + n * n, 0));
  if (!norm || !Number.isFinite(norm))
    throw Error(ui("Il modello ha restituito un vettore non valido."));
  return Float32Array.from(values, (n) => n / norm);
}
type Row = { id: string; hash: string };
export type IndexLabel = { repository: string; model: string; profile: string };
export class VectorIndex {
  constructor(
    readonly db: DatabaseSync,
    readonly scope: string,
    private label?: IndexLabel,
  ) {
    db.exec(
      "PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS files(scope TEXT,id TEXT,hash TEXT,PRIMARY KEY(scope,id)); CREATE TABLE IF NOT EXISTS vectors(scope TEXT,id TEXT,start INTEGER,stop INTEGER,vec BLOB,PRIMARY KEY(scope,id,start))",
    );
    db.exec(`CREATE TABLE IF NOT EXISTS index_labels(
      scope TEXT PRIMARY KEY, repository TEXT NOT NULL, model TEXT NOT NULL, profile TEXT NOT NULL)`);
    if (label && db.prepare("SELECT 1 FROM files WHERE scope=? LIMIT 1").get(scope))
      this.identify();
  }
  private identify() {
    if (!this.label) return;
    const { repository, model, profile } = this.label;
    this.db.prepare("INSERT OR IGNORE INTO index_labels VALUES(?,?,?,?)")
      .run(this.scope, repository, model, profile);
  }
  status() {
    const info = this.db
      .prepare(
        "SELECT count(*) AS chunks, max(length(vec))/4 AS dimensions FROM vectors WHERE scope=?",
      )
      .get(this.scope)!;
    return {
      chunks: Number(info.chunks),
      dimensions: Number(info.dimensions),
      files: Number(
        this.db
          .prepare("SELECT count(*) AS n FROM files WHERE scope=?")
          .get(this.scope)!.n,
      ),
    };
  }
  remove(id?: string) {
    if (id === undefined)
      this.db.prepare("DELETE FROM index_labels WHERE scope=?").run(this.scope);
    for (const table of ["vectors", "files"]) {
      if (id === undefined)
        this.db
          .prepare("DELETE FROM " + table + " WHERE scope=?")
          .run(this.scope);
      else
        this.db
          .prepare("DELETE FROM " + table + " WHERE scope=? AND id=?")
          .run(this.scope, id);
    }
  }
  async run(
    s: Session,
    mode: "index" | "search",
    embed: Embed,
    signal: AbortSignal,
    progress: (value: string) => void,
    id?: string,
    question = "",
  ) {
    const library = s.single ? s.library : await scan(s.root);
    if (id && !library.files.includes(id))
      throw Error(ui("Documento non disponibile nella libreria."));
    const ids = id ? [id] : library.files;
    const stored = new Map(
      (
        this.db
          .prepare("SELECT id,hash FROM files WHERE scope=?")
          .all(this.scope) as Row[]
      ).map((r) => [r.id, r.hash]),
    );
    const current = new Set(library.files);
    for (const old of stored.keys()) if (!current.has(old)) this.remove(old);
    let dim = this.status().dimensions,
      updated = 0,
      stale = 0,
      failed = 0;
    function validate(values: number[]) {
      const v = unit(values);
      if (dim && v.length !== dim)
        throw Error(
          ui("Dimensione del modello cambiata. Cancella e ricrea l’indice."),
        );
      dim = v.length;
      return v;
    }
    const hits: Hit[] = [];
    let q: Float32Array | undefined;
    if (mode === "search") {
      if (!this.status().chunks)
        throw Error(ui("Crea prima gli embedding per questo modello."));
      q = validate((await embed([question]))[0]);
    }
    const select = this.db.prepare(
      "SELECT start,stop,vec FROM vectors WHERE scope=? AND id=?",
    );
    const insert = this.db.prepare("INSERT INTO vectors VALUES(?,?,?,?,?)");
    for (const [i, file] of ids.entries()) {
      signal.throwIfAborted();
      if (i % 20 === 0)
        progress(
          (mode === "index" ? ui("Indicizzazione") : ui("Ricerca")) +
            " · " +
            (i + 1) +
            " / " +
            ids.length,
        );
      if (q && !stored.has(file)) {
        stale++;
        continue;
      }
      let source: string;
      try {
        source = normalize(await read(s.root, library, file));
      } catch {
        failed++;
        continue;
      }
      const hash = digest(source);
      if (q) {
        if (hash !== stored.get(file)) {
          stale++;
          continue;
        }
        const lines = [0];
        for (const m of source.matchAll(/\n/g)) lines.push(m.index! + 1);
        function line(pos: number) {
          let lo = 0,
            hi = lines.length;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (lines[mid] <= pos) lo = mid + 1;
            else hi = mid;
          }
          return lo;
        }
        let n = 0;
        for (const row of select.iterate(this.scope, file)) {
          const blob = row.vec as Uint8Array;
          const vector = new Float32Array(
            blob.buffer.slice(
              blob.byteOffset,
              blob.byteOffset + blob.byteLength,
            ),
          );
          if (vector.length !== q.length)
            throw Error(ui("Dimensioni non compatibili. Ricrea l’indice."));
          let score = 0;
          for (let k = 0; k < vector.length; k++) score += vector[k] * q[k];
          const start = Number(row.start),
            end = Number(row.stop);
          if (hits.length < 30 || score > hits[hits.length - 1].score) {
            hits.push({
              id: file,
              start,
              end,
              text: source.slice(start, end),
              score,
              heading: ui("Righe ") + line(start) + "–" + line(end - 1),
            });
            hits.sort((a, b) => b.score - a.score);
            if (hits.length > 30) hits.pop();
          }
          if (++n % 300 === 0) {
            await pause();
            signal.throwIfAborted();
          }
        }
        continue;
      }
      if (hash === stored.get(file)) continue;
      const parts = passages(file, source);
      const vectors: Float32Array[] = [];
      for (let j = 0; j < parts.length; j += 8) {
        signal.throwIfAborted();
        progress(
          i +
            1 +
            " / " +
            ids.length +
            " · " +
            file +
            " · " +
            (j + 1) +
            " / " +
            parts.length,
        );
        const batch = parts.slice(j, j + 8);
        const values = await embed(
          batch.map((p) =>
            [p.id, p.heading, p.text].filter(Boolean).join("\n"),
          ),
        );
        if (values.length !== batch.length)
          throw Error(ui("Risposta incompleta dal modello."));
        vectors.push(...values.map(validate));
      }
      signal.throwIfAborted();
      this.db.exec("BEGIN");
      try {
        this.identify();
        this.remove(file);
        this.db
          .prepare("INSERT INTO files VALUES(?,?,?)")
          .run(this.scope, file, hash);
        parts.forEach((p, k) =>
          insert.run(
            this.scope,
            file,
            p.start,
            p.end,
            Buffer.from(vectors[k].buffer),
          ),
        );
        this.db.exec("COMMIT");
        updated++;
      } catch (e) {
        this.db.exec("ROLLBACK");
        throw e;
      }
    }
    const first: Hit[] = [],
      rest: Hit[] = [];
    for (const hit of hits)
      (first.some((h) => h.id === hit.id) ? rest : first).push(hit);
    return {
      ...this.status(),
      updated,
      stale,
      failed,
      hits: [...first, ...rest].slice(0, 10).sort((a, b) => b.score - a.score),
    };
  }
}
