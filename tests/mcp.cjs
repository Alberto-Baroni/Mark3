const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StreamableHTTPClientTransport,
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");
const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-mcp-"));
  const sample = path.join(dir, "sample");
  await fs.mkdir(sample);
  const original = "# Documenti\n\n[API](Servizi.md)";
  await fs.writeFile(path.join(sample, "README.md"), original);
  await fs.writeFile(path.join(sample, "Servizi.md"), "# API");
  await fs.writeFile(path.join(sample, "Math.md"), "SDK workflow qzxqzxqzx $x$ `$skip$`\n\n$$\ny\n$$");
  const profile = "--user-data-dir=" + path.join(dir, "profile");
  const app = await launchItalian(
    process.argv[2]
      ? { executablePath: path.resolve(process.argv[2]), args: [profile] }
      : { args: [".", profile] },
  );
  const page = await app.firstWindow();
  const errors = [];
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 320));
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const key = (k) => page.keyboard.press(k);
  const source = page.locator(".cm-content");
  const replace = async (text) => {
    await source.click();
    await key("Control+a");
    await page.keyboard.insertText(text);
  };
  try {
    await app.evaluate(({ dialog, BrowserWindow, clipboard }, sample) => {
      clipboard.writeText = (value) => {
        globalThis.config = value;
      };
      BrowserWindow.getAllWindows()[0].setIgnoreMouseEvents(true);
      dialog.showOpenDialog = async () => ({
        filePaths: [sample],
        canceled: false,
      });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, sample);
    await click("Apri repository");
    await page.locator("article").waitFor();

    let client, url, headers;
    const id = "README.md";
    async function connect() {
      await click("Avvia MCP");
      await click("Copia per Codex");
      await page.getByText(/Configurazione copiata/).waitFor();
      const toml = await app.evaluate(() => globalThis.config);
      assert.ok(
        toml.includes("[mcp_servers.mark3]") && toml.includes("\nhttp_headers"),
      );
      await click("Copia JSON");
      await page.waitForFunction(
        () => !document.querySelector(".mcp fieldset").disabled,
      );
      const raw = await app.evaluate(() => globalThis.config);
      const cfg = JSON.parse(raw).mcpServers.mark3;
      url = cfg.url;
      headers = cfg.headers;
      assert.ok(toml.includes(headers.Authorization) && toml.includes(url));
      assert.equal(new URL(url).hostname, "127.0.0.1");
      assert.equal((await fetch(url)).status, 401);
      assert.equal(
        (
          await fetch(url, {
            headers: { ...headers, Origin: "https://example.invalid" },
          })
        ).status,
        403,
      );
      await click("Chiudi");
      client = new Client({ name: "mark3-test", version: "1" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(url), {
          requestInit: { headers },
        }),
      );
      return (await client.listTools()).tools.map((t) => t.name);
    }
    const call = async (name, args = {}, fail = false) => {
      const r = await client.callTool({
        name: "mark3_" + name,
        arguments: args,
      });
      assert.equal(
        !!r.isError,
        fail,
        name + " " + (r.isError ? r.content[0].text : ""),
      );
      return fail ? r.content[0].text : JSON.parse(r.content[0].text);
    };
    await click("MCP");
    const tools = await connect();
    assert.ok(!tools.includes("mark3_formula") && !tools.includes("mark3_reading"));
    const math = { id: "Math.md" };
    assert.deepEqual((await call("graph", { filter: "isolated" })).items.map(n => n.id), [math.id]);
    assert.equal((await call("graph", { query: "serv" })).items[0].incoming, 1);
    assert.deepEqual((await call("recent")).ids, [id]);
    assert.equal((await call("vector_status")).files, 0);
    const formulas = await call("formulas", { ...math, limit: 1 });
    assert.equal(formulas.total, 2);
    assert.equal(formulas.items[0].value, "x");
    assert.equal((await call("formulas", { ...math, offset: formulas.nextOffset })).items[0].display, true);
    const spelling = await call("spell", math);
    assert.deepEqual(spelling.languages, ["it-IT", "en-US"]);
    assert.deepEqual(spelling.items.map(i => i.word), ["qzxqzxqzx"]);
    await call("spell", { id: "../private.md" }, true);
    assert.equal((await call("status")).active, id);
    assert.deepEqual((await call("list", { query: "path:servizi" })).ids, [
      "Servizi.md",
    ]);
    assert.deepEqual((await call("links", { id })).outgoing, ["Servizi.md"]);
    assert.equal(
      (await call("read", { id: "Servizi.md", offset: 2 })).text,
      "API",
    );
    await call("read", { id: "../private.md" }, true);
    await call("edit", {}, true);
    await client.close();
    await click("MCP · Lettura");
    await click("Arresta MCP");
    await assert.rejects(fetch(url, { headers }));
    await page.getByRole("checkbox", { name: /Consenti modifiche/ }).check();
    const writable = await connect();
    assert.ok(writable.includes("mark3_formula") && writable.includes("mark3_reading"));
    const reading = { width: "wide", zoom: 120, font: 20 };
    await call("reading", { zoom: 250 }, true);
    await call("reading", reading);
    assert.deepEqual((await call("status")).reading, reading);
    const { from, to } = formulas.items[0];
    const formula = { ...math, from, to, revision: (await call("open", math)).revision, text: "x^2" };
    await call("formula", { ...formula, text: "$x$" }, true);
    await call("formula", { ...formula, text: "\\frac{" }, true);
    const updated = await call("formula", formula);
    assert.equal(updated.dirty, true);
    await call("formula", formula, true);
    assert.equal((await call("formulas", math)).items[0].value, "x^2");
    assert.ok((await fs.readFile(path.join(sample, math.id), "utf8")).includes("$x$"));
    await call("create", { id: "../private.md", text: "x" }, true);
    await call("create", { id: "README.md", text: "x" }, true);
    await call("create", { id: "Nuovo.md", text: "# Prova" });
    assert.equal((await call("read", { id: "Nuovo.md" })).text, "# Prova");
    assert.equal(await fs.readFile(path.join(sample, id), "utf8"), original);
    const doc = await call("open", { id: "Servizi.md", mode: "edit" });
    await replace("Bozza umana");
    const ref = { id: "Servizi.md" };
    const edit = {
      ...ref,
      from: 0,
      to: 5,
      text: "Nota",
      revision: doc.revision,
    };
    await call("edit", edit, true);
    const draft = await call("read", ref);
    assert.equal(draft.text, "Bozza umana");
    const changed = await call("edit", { ...edit, revision: draft.revision });
    assert.equal((await call("read", ref)).text, "Nota umana");
    assert.equal(await fs.readFile(path.join(sample, ref.id), "utf8"), "# API");
    await call("save", { ...ref, revision: draft.revision }, true);
    await call("save", { ...ref, revision: changed.revision });
    assert.equal(
      await fs.readFile(path.join(sample, ref.id), "utf8"),
      "Nota umana",
    );
    await source.click();
    await key("Control+z");
    assert.equal((await call("read", ref)).text, "Bozza umana");
    const current = await call("read", ref);
    await fs.writeFile(path.join(sample, ref.id), "Aggiornamento esterno");
    await call("save", { ...ref, revision: current.revision }, true);
    assert.equal(await fs.readFile(path.join(sample, ref.id), "utf8"), "Aggiornamento esterno");
    await client.close();
    await click("Apri repository");
    await page.getByRole("button", { name: "MCP", exact: true }).waitFor();
    await assert.rejects(fetch(url, { headers }));
    assert.deepEqual(errors, []);
    console.log(
      "MCP OK: sessione, permessi, ricerca, link, schede, revisioni, salvataggio, undo e revoca",
    );
  } catch (e) {
    console.error((await page.locator("body").innerText()).slice(-1200));
    throw e;
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => {});
  }
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
