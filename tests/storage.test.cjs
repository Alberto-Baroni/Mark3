const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { normalize, encode, replace, Drafts } = require("../build/storage");
async function folder(t) {
  const dir = await fs.mkdtemp(path.resolve(".test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}
test("Preserva BOM e terminatori originali, anche misti se invariati", () => {
  const raw = "\ufeffCittà\r\nA\nB";
  assert.equal(encode(normalize(raw), raw), raw);
  assert.equal(encode("Città\nC", raw), "\ufeffCittà\r\nC");
});
test("Il salvataggio controlla il contenuto e rimuove i temporanei", async (t) => {
  const dir = await folder(t),
    file = path.join(dir, "a.md");
  await replace(file, "prima", null);
  await replace(file, "dopo", Buffer.from("prima"));
  await assert.rejects(
    replace(file, "conflitto", Buffer.from("prima")),
    /modificato/,
  );
  await assert.rejects(replace(file, "nuovo", null));
  assert.equal(await fs.readFile(file, "utf8"), "dopo");
  assert.deepEqual(await fs.readdir(dir), ["a.md"]);
});
test("Recupera solo l’ultima bozza e rispetta la rimozione", async (t) => {
  const dir = await folder(t),
    drafts = new Drafts(dir),
    key = randomUUID();
  await Promise.all(
    ["a", "b"].map((text) => drafts.update(key, { name: "a.md", text })),
  );
  assert.deepEqual(await new Drafts(dir).list(), [
    { key, name: "a.md", text: "b" },
  ]);
  await drafts.update(key);
  assert.deepEqual(await drafts.list(), []);
});
