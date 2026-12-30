const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");

async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-keys-"));
  const directory = path.join(dir, "api-keys");
  const received = [];
  const server = require("node:http").createServer((req, res) => {
    received.push(req.headers.authorization);
    res.end(JSON.stringify({ data: [{ id: "test" }] }));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/v1";
  try {
    for (const first of [true, false]) {
      const app = await launchItalian({ args: [".", "--user-data-dir=" + dir] });
      try {
        const page = await app.firstWindow();
        page.setDefaultTimeout(8000);
        const click = name => page.getByRole("button", { name, exact: true }).first().click();
        const field = name => page.getByLabel(name, { exact: true });
        await click("Impostazioni");
        await click("Assistente IA");
        if (first) {
          await field("Server IA").selectOption("local");
          await field("URL base API").fill(base);
          await field("Chiave API").fill("fake-secret-1");
          await click("Salva chiave");
          await page.getByText("Chiave salvata con cifratura.").waitFor();
          await field("Chiave API").fill("fake-secret-2");
          await click("Sostituisci chiave");
          await page.getByText("Chiave salvata con cifratura.").waitFor();
          const files = await fs.readdir(directory);
          assert.equal(files.length, 1);
          assert.ok(!(await fs.readFile(path.join(directory, files[0]))).includes("fake-secret"));
          assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes("fake-secret"));
        } else {
          await page.getByText("Rimuovi chiave").waitFor();
          assert.equal(await field("Chiave API").inputValue(), "");
          const load = async expected => {
            await click("Carica modelli");
            await page.getByText("1 modelli disponibili").waitFor();
            assert.equal(received.at(-1), expected);
          };
          await load("Bearer fake-secret-2");
          await field("URL base API").fill(base + "/other");
          await load(undefined);
          await field("URL base API").fill(base);
          await click("Rimuovi chiave");
          await page.getByText("Chiave rimossa.").waitFor();
          assert.deepEqual(await fs.readdir(directory), []);
          await load(undefined);
        }
      } finally {
        await app.evaluate(({ app }) => app.exit()).catch(() => {});
        await app.close().catch(() => {});
      }
    }
    console.log("Chiavi API: cifratura, sostituzione, riavvio, isolamento URL e rimozione OK");
  } finally {
    server.close();
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
