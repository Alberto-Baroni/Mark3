import { ui, setLanguage } from "./locale";
import { DatabaseSync } from "node:sqlite";
import { parentPort, workerData } from "node:worker_threads";
import { VectorIndex, type IndexLabel } from "./vectors";

export type Policy = { enabled: boolean; days: number; mb: number };
export type Operation =
  | { action: "status" | "compact" | "clean" | "auto" | "list" }
  | { action: "delete"; scope: string }
  | { action: "save"; policy: Policy };

function listIndexes(db: DatabaseSync, active: string) {
  // Count stored values, excluding shared SQLite pages and B-tree overhead.
  return db.prepare(`WITH documents AS (
    SELECT scope, count(*) AS files, sum(octet_length(scope)+octet_length(id)+octet_length(hash)) AS bytes
    FROM files GROUP BY scope
  ), fragments AS (
    SELECT scope, count(*) AS chunks, sum(octet_length(scope)+octet_length(id)+length(vec)) AS bytes
    FROM vectors GROUP BY scope
  )
  SELECT u.scope, u.used, l.repository, l.model, l.profile, d.files,
         coalesce(f.chunks,0) AS chunks, d.bytes+coalesce(f.bytes,0) AS bytes
  FROM cache_usage u JOIN documents d USING(scope)
  LEFT JOIN fragments f USING(scope) LEFT JOIN index_labels l USING(scope)
  ORDER BY bytes DESC, u.used DESC, u.scope`).all().map(row => ({
    scope: String(row.scope), active: row.scope === active, used: Number(row.used),
    repository: String(row.repository ?? ""), model: String(row.model ?? ""),
    profile: String(row.profile ?? ""), files: Number(row.files),
    chunks: Number(row.chunks), bytes: Number(row.bytes),
  }));
}

export function maintain(db: DatabaseSync, active: string, op: Operation, now = Date.now(), label?: IndexLabel) {
  new VectorIndex(db, active, label);
  const scalar = (sql: string) => Number(Object.values(db.prepare(sql).get()!)[0]);
  const page = scalar("PRAGMA page_size");
  const size = () => scalar("PRAGMA page_count") * page;
  const free = () => scalar("PRAGMA freelist_count") * page;
  const before = size();
  let removed = 0;
  db.exec("BEGIN IMMEDIATE");
  let policy: Policy;
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS cache_policy(
      id INTEGER PRIMARY KEY, enabled INTEGER, days INTEGER, mb INTEGER);
      INSERT OR IGNORE INTO cache_policy VALUES(1,1,90,500);
      CREATE TABLE IF NOT EXISTS cache_usage(scope TEXT PRIMARY KEY, used INTEGER NOT NULL)`);
    // Older databases have no access dates. Give each existing index a full grace period.
    db.prepare("INSERT OR IGNORE INTO cache_usage SELECT DISTINCT scope, ? FROM files").run(now);
    db.exec("DELETE FROM cache_usage WHERE NOT EXISTS (SELECT 1 FROM files WHERE files.scope=cache_usage.scope)");
    db.exec("DELETE FROM index_labels WHERE NOT EXISTS (SELECT 1 FROM cache_usage WHERE cache_usage.scope=index_labels.scope)");
    function remove(scope: string) {
      if (!db.prepare("DELETE FROM cache_usage WHERE scope=?").run(scope).changes)
        throw Error(ui("Indice non più disponibile."));
      new VectorIndex(db, scope).remove();
      removed++;
    }
    if (op.action === "delete") remove(op.scope);
    if (op.action === "auto")
      db.prepare("UPDATE cache_usage SET used=? WHERE scope=?").run(now, active);
    if (op.action === "save") {
      const { enabled, days, mb } = op.policy;
      db.prepare("UPDATE cache_policy SET enabled=?, days=?, mb=? WHERE id=1").run(+enabled, days, mb);
    }
    const row = db.prepare("SELECT enabled,days,mb FROM cache_policy WHERE id=1").get()!;
    policy = { enabled: !!row.enabled, days: Number(row.days), mb: Number(row.mb) };
    if (op.action === "clean" || (policy.enabled && (op.action === "auto" || op.action === "save"))) {
      const candidates = db.prepare("SELECT scope,used FROM cache_usage WHERE scope<>? ORDER BY used,scope").all(active);
      for (const candidate of candidates) {
        if (Number(candidate.used) > now - policy.days * 86400000 &&
            size() - free() <= policy.mb * 1e6) break;
        remove(String(candidate.scope));
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  const limit = policy.mb * 1e6;
  const reclaimable = free();
  const automatic = policy.enabled && (op.action === "auto" || op.action === "save");
  let warning = "";
  if (op.action === "compact" || op.action === "clean" ||
      (automatic && reclaimable > 0 &&
        ((size() > limit && size() - reclaimable <= limit) ||
          reclaimable >= Math.max(1e6, size() * 0.2)))) {
    // VACUUM runs outside the transaction. Keep the committed result visible on failure.
    try {
      db.exec("VACUUM");
    } catch (error) {
      warning = ui("Compattazione non riuscita. ") + String(error);
    }
  }
  const bytes = size();
  return {
    entries: op.action === "list" || op.action === "delete" ? listIndexes(db, active) : undefined,
    bytes, free: free(), recovered: Math.max(0, before - bytes), policy, removed, warning,
    indexes: scalar("SELECT count(*) FROM cache_usage"),
    files: scalar("SELECT count(*) FROM files"),
    chunks: scalar("SELECT count(*) FROM vectors"),
    protectedIndex: !!active && !!db.prepare("SELECT 1 FROM cache_usage WHERE scope=?").get(active),
    over: bytes - free() > limit,
  };
}
export type Report = ReturnType<typeof maintain>;

if (parentPort) {
  const { path, active, operation, label } = workerData;
  setLanguage(workerData.language);
  const db = new DatabaseSync(path);
  try {
    parentPort.postMessage(maintain(db, active, operation, Date.now(), label));
  } finally {
    db.close();
  }
}
