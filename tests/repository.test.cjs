const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { scan, read } = require("../build/repository");

async function fixture(t) {
  const root = await fs.realpath(await fs.mkdtemp(path.resolve(".test-")));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const name of ["docs", "node_modules", ".git"])
    await fs.mkdir(path.join(root, name));
  for (const file of [
    "a.md",
    "README.md",
    "docs/è.MARKDOWN",
    ".git/a.md",
    "node_modules/a.md",
    "a.txt",
  ])
    await fs.writeFile(path.join(root, file), "Città");
  return root;
}
test("Filtra i percorsi e privilegia il README", async (t) => {
  const root = await fixture(t);
  const lib = await scan(root);
  assert.deepEqual(lib.files, ["a.md", "docs/è.MARKDOWN", "README.md"]);
  assert.equal(lib.initial, "README.md");
  assert.equal(await read(root, lib, lib.files[1]), "Città");
});
test("Il file singolo limita la lettura al documento scelto", async (t) => {
  const root = await fixture(t);
  const lib = await scan(root, "a.md");
  for (const id of ["README.md", "../a.md", "a.txt"])
    await assert.rejects(read(root, lib, id));
  await assert.rejects(scan(root, "a.txt"));
});
test("Rifiuta file oltre il limite", async (t) => {
  const root = await fixture(t);
  await fs.truncate(path.join(root, "a.md"), 10 * 1024 * 1024 + 1);
  await assert.rejects(read(root, await scan(root), "a.md"), /10 MiB/);
});
