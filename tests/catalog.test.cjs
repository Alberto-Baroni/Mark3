const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { Catalog, apply, rewrite } = require("../build/catalog");
const { refs, resolveId } = require("../build/links");
const { git } = require("../build/git");
async function fixture(t) {
  const root = await fs.mkdtemp(path.resolve(".test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 4 }));
  return root;
}
test("WikiLink, omonimi, codice e spostamenti con immagini", () => {
  const files = ["docs/Guida.md", "API.md", "docs/A.md", "altro/A.md"];
  assert.equal(resolveId("API.md", "A", files, true), undefined);
  assert.equal(resolveId("API.md", "docs/A#Esempio", files, true), "docs/A.md");
  assert.equal(refs("~~~md\n[[Ignora]]\n~~~\n" + "`[[Ignora]]`").length, 0);
  assert.equal(
    rewrite(
      files[0],
      "[API](../API.md#v1) ![](icona.png)",
      files,
      files[0],
      "Guida.md",
    ),
    "[API](API.md#v1) ![](docs/icona.png)",
  );
  assert.equal(
    rewrite(files[1], "[[Guida#A|leggi]]", files, files[0], "Guida nuova.md"),
    "[[Guida nuova#A|leggi]]",
  );
});
test("FTS5, metadati, sezioni mancanti e ricostruzione", async (t) => {
  const root = await fixture(t);
  const s = { root, library: { name: "Demo", files: [] }, single: false };
  const a = path.join(root, "A.md");
  await fs.writeFile(
    a,
    "---\nauthor: Ada\ntags: [manuale]\n---\n# Test\n[[B#API]]\n[[Assente]]",
  );
  await fs.writeFile(path.join(root, "B.md"), "# API");
  const c = new Catalog();
  const entries = await c.build(s);
  assert.deepEqual(entries[0].broken, ["Assente"]);
  assert.deepEqual(c.search("author:ada tag:manuale path:a test"), ["A.md"]);
  await fs.writeFile(a, "altro");
  await c.build(s);
  assert.deepEqual(c.search("test"), []);
  c.db.close();
});
test("Errore sulla seconda scrittura ripristina la prima", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(path.join(root, "a.md"), "originale");
  await assert.rejects(
    apply(root, [
      { id: "a.md", before: "originale", after: "nuovo" },
      { id: "b.md", before: "assente", after: "altro" },
    ]),
  );
  assert.equal(await fs.readFile(path.join(root, "a.md"), "utf8"), "originale");
});
test("Git isolato: stato, staging, commit, cronologia, branch, diff e remoto locale", async (t) => {
  const dir = await fixture(t);
  const root = path.join(dir, "repo");
  const local = (...args) =>
    execFileSync("git", args, { cwd: root, windowsHide: true });
  await fs.mkdir(root);
  local("init", "-b", "main");
  local("config", "user.name", "Mark3 Test");
  local("config", "user.email", "test@example.invalid");
  local("config", "commit.gpgsign", "false");
  await fs.writeFile(path.join(root, "a.md"), "prima");
  assert.match(await git(root, "status", ""), /a.md/);
  await git(root, "stage", "a.md");
  await git(root, "commit", "Primo");
  assert.match(await git(root, "history", ""), /Primo/);
  await git(root, "branch", "prova");
  assert.match(await git(root, "branches", ""), /prova/);
  await git(root, "switch", "main");
  await fs.writeFile(path.join(root, "a.md"), "dopo");
  assert.match(await git(root, "diff", ""), /dopo/);
  local("init", "--bare", "../origin.git");
  local("remote", "add", "origin", "../origin.git");
  local("push", "-u", "origin", "main");
  await git(root, "push", "");
  await git(root, "pull", "");
  await assert.rejects(git(root, "clone", "file:///tmp"));
});
