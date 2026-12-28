const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const { maintain } = require("../build/maintenance");
const { VectorIndex } = require("../build/vectors");
const day = 86400000;

function fixture(t) {
  const dir = fs.mkdtempSync(path.resolve(".test-maintenance-"));
  const file = path.join(dir, "vectors.sqlite");
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  function add(scope, bytes = 400000) {
    new VectorIndex(db, scope);
    db.prepare("INSERT INTO files VALUES(?,?,?)").run(scope, "a", "hash");
    db.prepare("INSERT INTO vectors VALUES(?,?,0,1,zeroblob(?))").run(scope, "a", bytes);
  }
  return { db, add, file };
}

test("Gestione indici, identificazione progressiva ed eliminazione selettiva", t => {
  const { db, add } = fixture(t);
  add("old", 3000);
  add("current", 6000);
  const label = { repository: "docs", model: "embed", profile: "local" };
  maintain(db, "current", { action: "auto" }, 1234, label);
  const list = maintain(db, "current", { action: "list" }, 5678);
  assert.equal(list.entries.length, 2);
  const [current, old] = list.entries;
  assert.equal(current.used, 1234);
  assert.equal(current.model, "embed");
  assert.equal(current.repository, "docs");
  assert.ok(current.active && current.bytes >= 6000);
  assert.equal(old.repository, "");
  assert.equal(old.chunks, 1);
  assert.ok(old.bytes >= 3000 && old.bytes < 4000);
  const identified = maintain(db, "old", { action: "list" }, 9999, { ...label, model: "other" });
  assert.equal(identified.entries[1].model, "other");
  assert.equal(identified.entries[1].used, 1234);
  const result = maintain(db, "current", { action: "delete", scope: "old" });
  assert.deepEqual(result.entries, [current]);
  assert.equal(result.removed, 1);
  assert.equal(result.files, 1);
  assert.equal(result.chunks, 1);
  assert.equal(db.prepare("SELECT count(*) AS n FROM index_labels").get().n, 1);
  assert.throws(() => maintain(db, "", { action: "delete", scope: "old" }));
  assert.equal(maintain(db, "current", { action: "delete", scope: "current" }).indexes, 0);
});

test("Indici preesistenti, scadenza, protezione e compattazione automatica", t => {
  const { db, add, file } = fixture(t);
  add("old", 1500000);
  add("active");
  const initial = maintain(db, "", { action: "status" }, 0);
  assert.deepEqual(initial.policy, { enabled: true, days: 90, mb: 500 });
  assert.equal(maintain(db, "active", { action: "auto" }, 89 * day).removed, 0);
  const report = maintain(db, "active", { action: "auto" }, 91 * day);
  assert.equal(report.removed, 1);
  assert.equal(report.chunks, 1);
  assert.ok(report.protectedIndex);
  assert.ok(fs.statSync(file).size < initial.bytes - 1000000);
});

test("Il limite elimina solo l’indice meno recente e segnala il superamento residuo", t => {
  const { db, add } = fixture(t);
  for (const scope of ["active", "recent", "old"]) add(scope);
  maintain(db, "", { action: "status" }, 0);
  maintain(db, "recent", { action: "auto" }, day);
  const policy = { enabled: true, mb: 1, days: 90 };
  const report = maintain(db, "active", { action: "save", policy }, 2 * day);
  assert.equal(report.removed, 1);
  assert.ok(report.bytes <= 1e6);
  assert.equal(new VectorIndex(db, "old").status().files, 0);
  add("large", 1400000);
  const large = maintain(db, "large", { action: "auto" }, 3 * day);
  assert.ok(large.over && large.protectedIndex);
  assert.equal(large.indexes, 1);
});

test("Pulizia disattivata, compattazione senza rimozione e pulizia manuale", t => {
  const { db, add, file } = fixture(t);
  add("unused");
  add("active");
  add("deleted");
  const policy = { enabled: false, mb: 1, days: 1 };
  maintain(db, "", { action: "save", policy }, 0);
  const report = maintain(db, "active", { action: "auto" }, day * 2);
  assert.equal(report.indexes, 3);
  assert.deepEqual(report.policy, policy);
  new VectorIndex(db, "deleted").remove();
  const before = fs.statSync(file).size;
  const compact = maintain(db, "active", { action: "compact" }, day * 3);
  assert.equal(compact.indexes, 2);
  assert.ok(fs.statSync(file).size < before);
  const clean = maintain(db, "active", { action: "clean" }, day * 4);
  assert.equal(clean.removed, 1);
  assert.ok(clean.protectedIndex);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
});
