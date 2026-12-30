const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { findPandoc } = require("../build/pandoc");

test("Pandoc portatile, installato e PATH. La versione di sviluppo resta separata", t => {
  const root = fs.mkdtempSync(path.resolve(".test-pandoc-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const add = (...parts) => {
    const dir = path.join(root, ...parts);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, "pandoc.exe");
    fs.writeFileSync(file, "");
    return file;
  };
  const dev = add("tools", "pandoc-3.15");
  assert.equal(findPandoc(root, true, { PATH: "tools/pandoc-3.15" }), undefined);
  assert.equal(findPandoc(root, false, {}), dev);
  const system = add("custom path");
  const env = { PATH: '"' + path.dirname(system) + '"', LOCALAPPDATA: path.join(root, "local") };
  assert.equal(findPandoc(root, true, env), system);
  const installed = add("local", "Pandoc");
  assert.equal(findPandoc(root, true, env), installed);
  const portable = add("pandoc");
  assert.equal(findPandoc(root, true, env), portable);
});
