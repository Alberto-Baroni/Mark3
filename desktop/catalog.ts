import { ui } from "./locale";
import { DatabaseSync } from "node:sqlite";
import { parse } from "yaml";
import { join, dirname, relative, resolve, isAbsolute, sep } from "node:path";
import * as fs from "node:fs/promises";
import { read, scan, Library } from "./repository";
import { refs, Entry, resolveId, slug, decode } from "./links";
import { replace } from "./storage";
import { treeStatus } from "./git";
export type Session = { root: string; library: Library; single: boolean };
export function within(root: string, file: string) {
  const rel = relative(root, file);
  return !isAbsolute(rel) && rel.split(sep)[0] !== "..";
}
export async function collect(s: Session) {
  const texts = new Map<string, string>();
  const entries: Entry[] = [];
  for (const id of s.library.files) {
    const entry: Entry = { id, headings: [], meta: "", links: [], broken: [] };
    entries.push(entry);
    try {
      const text = await read(s.root, s.library, id);
      texts.set(id, text);
      entry.headings = Array.from(text.matchAll(/^#{1,6}\s+(.+)$/gm), (m) =>
        m[1].trim(),
      );
      const yaml = text
        .replace(/^\uFEFF/, "")
        .match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
      if (yaml) {
        const data = parse(yaml[1], { schema: "failsafe", maxAliasCount: 20 });
        entry.meta = Object.entries(data ?? {})
          .flatMap(([k, v]) =>
            [v].flat().map((x) => (k === "tags" ? "tag" : k) + ":" + x),
          )
          .join(" ");
      }
    } catch (e) {
      entry.warning = String(e);
    }
  }
  const lookup = new Map(entries.map((e) => [e.id, e]));
  for (const e of entries) {
    for (const r of refs(texts.get(e.id) ?? "")) {
      if (r.image) continue;
      const target = resolveId(e.id, r.url, s.library.files, r.wiki);
      const hash = decode(r.url.split("#")[1] || "");
      if (target && !e.links.includes(target)) e.links.push(target);
      if (
        !target ||
        (hash &&
          !lookup.get(target)?.headings.some((h) => slug(h) === slug(hash)))
      )
        e.broken.push(r.url);
    }
  }
  return { texts, entries };
}
export class Catalog {
  ignoredFolders: string[] = [];
  db = new DatabaseSync(":memory:");
  entries: Entry[] = [];
  constructor() {
    this.db.exec("CREATE VIRTUAL TABLE docs USING fts5(id,body,meta)");
  }
  async build(s: Session) {
    const library = s.single ? s.library : await scan(s.root);
    const [{ texts, entries }, status] = await Promise.all([
      collect({ ...s, library }),
      s.single ? undefined : treeStatus(s.root, library.files),
    ]);
    this.ignoredFolders = status?.folders ?? [];
    this.db.exec("DELETE FROM docs");
    const insert = this.db.prepare("INSERT INTO docs VALUES(?,?,?)");
    for (const e of entries) {
      if (status?.ignored.has(e.id)) e.ignored = true;
      else if (status?.untracked.has(e.id)) e.untracked = true;
      else if (status?.modified.has(e.id)) e.modified = true;
      insert.run(e.id, texts.get(e.id) ?? "", e.meta);
    }
    this.entries = entries;
    s.library = library;
    return entries;
  }
  search(q: string) {
    const filters: string[] = [],
      terms: string[] = [];
    for (const w of q.toLowerCase().trim().split(/\s+/))
      if (w.includes(":")) filters.push(w);
      else if (w) terms.push('"' + w.replaceAll('"', '""') + '"*');
    const ids = terms.length
      ? new Set(
          this.db
            .prepare("SELECT id FROM docs WHERE docs MATCH ? ORDER BY rank")
            .all(terms.join(" "))
            .map((r) => r.id),
        )
      : null;
    return this.entries
      .filter(
        (e) =>
          (!ids || ids.has(e.id)) &&
          filters.every((f) =>
            f.startsWith("path:")
              ? e.id.toLowerCase().includes(f.slice(5))
              : e.meta.toLowerCase().includes(f),
          ),
      )
      .map((e) => e.id);
  }
}

export function rewrite(
  id: string,
  raw: string,
  files: string[],
  old: string,
  next: string,
) {
  for (const r of refs(raw).reverse()) {
    const [address, ...hash] = r.url.split("#");
    if (!address) continue;
    const target = resolveId(id, r.url, files, r.wiki);
    if (target !== old && id !== old) continue;
    if (!target && !r.image) continue;
    const dest =
      target === old ? next : (target ?? join(dirname(id), decode(address)));
    const path = r.wiki
      ? dest.replace(/\.(md|markdown)$/i, "")
      : relative(dirname(id === old ? next : id), dest)
          .split(sep)
          .map(encodeURIComponent)
          .join("/");
    raw = raw.slice(0, r.start) + [path, ...hash].join("#") + raw.slice(r.end);
  }
  return raw;
}
export type Change = {
  id: string;
  before: string | null;
  after: string | null;
};
export async function apply(root: string, changes: Change[], rollback = false) {
  const done: Change[] = [];
  try {
    for (const c of changes) {
      const file = resolve(root, c.id);
      if (
        !within(root, file) ||
        relative(await fs.realpath(dirname(file)), dirname(file))
      )
        throw Error(ui("Percorso non valido"));
      if (c.after === null) {
        if (
          (await fs.lstat(file)).isSymbolicLink() ||
          (await fs.readFile(file, "utf8")) !== c.before
        )
          throw Error(ui("Documento cambiato"));
        await fs.unlink(file);
      } else
        await replace(
          file,
          c.after,
          c.before === null ? null : Buffer.from(c.before),
        );
      done.unshift({ id: c.id, before: c.after, after: c.before });
    }
    return done;
  } catch (e) {
    if (done.length && !rollback) await apply(root, done, true);
    throw e;
  }
}
