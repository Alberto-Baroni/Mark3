const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { fileHistory } = require("../build/fileHistory");
async function fixture(t) {
  const root = await fs.mkdtemp(path.resolve(".test-git-"));
  t.after(() => fs.rm(root, { force: true, recursive: true, maxRetries: 4 }));
  const git = (...args) =>
    execFileSync(
      "git",
      ["-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args],
      { cwd: root, windowsHide: true, encoding: "utf8" },
    ).trim();
  git("init", "-b", "main");
  git("config", "user.name", "Ada");
  git("config", "user.email", "ada@example.invalid");
  return { root, git };
}
test("Storico e blame seguono le rinomine e separano il testo locale", async (t) => {
  const { root, git } = await fixture(t);
  const old = "Prima [1].md",
    name = "docs/Guida città.md";
  const first = "# Titolo\nRiga uno\nRiga due\n";
  await fs.writeFile(path.join(root, old), first);
  git("add", "--", old);
  git("commit", "-m", "Inizio");
  await fs.mkdir(path.join(root, "docs"));
  git("mv", old, name);
  git("commit", "-m", "Sposta");
  const file = path.join(root, name);
  await fs.writeFile(file, first + "Nuova\n");
  git("commit", "-am", "Aggiunta", "--author=Bruno <b@example.invalid>");
  await fs.writeFile(path.join(root, "altro.md"), "altro");
  git("add", "altro.md");
  git("commit", "-m", "Estraneo");
  const before = git("status", "--porcelain");
  const h = await fileHistory(file);
  assert.deepEqual(
    h.revisions.map((x) => x.subject),
    ["Aggiunta", "Sposta", "Inizio"],
  );
  assert.equal(h.revisions[2].path, old);
  assert.equal(await h.text(h.revisions[2].sha), first);
  assert.equal(await h.text(h.revisions[0].sha), first + "Nuova\n");
  assert.deepEqual(
    (await h.blame(h.revisions[0].sha, "")).map((l) => l.author),
    ["Ada", "Ada", "Ada", "Bruno"],
  );
  assert.equal((await h.blame(h.revisions[2].sha, ""))[0].author, "Ada");
  const local = await h.blame("", first + "Nuova\nBozza\n");
  assert.equal(local.at(-1).author, "Modifica locale");
  assert.equal(local.at(-2).author, "Bruno");
  await assert.rejects(h.text("HEAD:altro.md"));
  assert.equal(before, git("status", "--porcelain"));
});
test("Blame conserva le attribuzioni con BOM, CRLF e file senza a capo finale", async (t) => {
  const { root, git } = await fixture(t);
  const file = path.join(root, "righe.md");
  await fs.writeFile(file, "\ufeffUno\r\nDue\r\nTre");
  git("add", "righe.md");
  git("commit", "-m", "Righe Windows");
  const history = await fileHistory(file);
  const rows = await history.blame("", "Uno\nNuova\nTre");
  assert.deepEqual(rows.map((r) => r.text), ["Uno", "Nuova", "Tre"]);
  assert.deepEqual(rows.map((r) => r.author), ["Ada", "Modifica locale", "Ada"]);
});
test("File senza commit e non tracciati", async (t) => {
  const { root, git } = await fixture(t);
  const file = path.join(root, "nuovo.md");
  await fs.writeFile(file, "test");
  await assert.rejects(fileHistory(file), /Nessun/);
  git("commit", "--allow-empty", "-m", "Iniziale");
  await assert.rejects(fileHistory(file), /Nessuna versione/);
});
