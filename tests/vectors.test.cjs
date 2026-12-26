const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { VectorIndex, passages } = require("../build/vectors");
test("Sezioni, blocchi di codice e righe lunghe", () => {
  const text =
    "# Titolo\n\n~~~sh\n# non titolo\n~~~\n## Fine\n" + "ciao ".repeat(600);
  const p = passages("note.md", text);
  assert.ok(p.length >= 4);
  assert.equal(p[0].heading, "Titolo");
  assert.equal(p[1].heading, "Fine");
  for (const part of p)
    assert.equal(text.slice(part.start, part.end), part.text);
});
test("SQLite persistente, isolamento, annullamento, file cambiati e rimossi", async (t) => {
  const root = await fs.mkdtemp(path.resolve(".test-vectors-"));
  const file = path.join(root, "a.md"),
    cache = path.join(root, "v.sqlite");
  const session = { root, single: false };
  let db = new DatabaseSync(cache);
  t.after(async () => {
    db.close();
    await fs.rm(root, { recursive: true, force: true });
  });
  const sig = new AbortController();
  const embed = async (inputs) => inputs.map(() => [4, 3]);
  const run = (mode = "index", fn = embed) =>
    new VectorIndex(db, "one").run(
      session,
      mode,
      fn,
      sig.signal,
      () => {},
      undefined,
      "query",
    );
  await fs.writeFile(file, "# Documenti");
  assert.equal((await run()).updated, 1);
  db.close();
  db = new DatabaseSync(cache);
  assert.equal(new VectorIndex(db, "two").status().chunks, 0);
  assert.equal((await run()).updated, 0);
  assert.ok((await run("search")).hits[0].score > 0.99);
  await assert.rejects(
    run("search", async () => [[1, 2, 3]]),
    /Dimensione/,
  );
  await fs.writeFile(file, "# Modificato");
  assert.equal((await run("search")).stale, 1);
  assert.equal((await run("search")).hits.length, 0);
  await assert.rejects(run("index", async () => [[0, 0]]));
  assert.equal((await run()).updated, 1);
  await fs.unlink(file);
  assert.equal((await run()).files, 0);
  await fs.writeFile(file, "# Nuovo");
  sig.abort();
  await assert.rejects(run(), { name: "AbortError" });
});
