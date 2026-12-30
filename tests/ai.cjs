const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-ai-"));
  const sample = path.join(dir, "sample");
  await fs.mkdir(sample);
  const original = "#Titolo\n\nUna casaa.\n\nRiservato";
  await fs.writeFile(path.join(sample, "README.md"), original);
  await fs.writeFile(path.join(sample, "Servizi.md"), "# API");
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
  const calls = [];
  const server = require("node:http").createServer(async (req, res) => {
    const parts = [];
    for await (const p of req) parts.push(p);
    const raw = Buffer.concat(parts).toString();
    calls.push({ url: req.url, raw, key: req.headers.authorization });
    if (req.url === "/v1/models")
      return res.end(
        JSON.stringify({ data: [{ id: "test-llm" }, { id: "second" }] }),
      );
    if (req.url === "/redirect/models") {
      res.writeHead(302, { Location: "/v1/models" });
      return res.end();
    }
    if (req.url !== "/v1/chat/completions") {
      res.writeHead(404);
      return res.end();
    }
    const prompt = JSON.parse(raw).messages[1].content;
    if (prompt === "WAIT") return;
    const content = prompt.includes("MD018")
      ? "# Titolo\n"
      : prompt.includes("casaa")
        ? "Una casa."
        : prompt.includes("diagramma")
          ? "```mermaid\nflowchart TD\n A --> B\n```"
          : "## Bozza";
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    await app.evaluate(({ dialog, BrowserWindow }, sample) => {
      BrowserWindow.getAllWindows()[0].setIgnoreMouseEvents(true);
      dialog.showOpenDialog = async () => ({
        filePaths: [sample],
        canceled: false,
      });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, sample);
    await click("Apri repository");
    await page.locator("article").waitFor();

    const field = (name) =>
      page
        .getByLabel(name, { exact: true })
        .and(page.locator("input,textarea,select"));
    const result = field("Proposta IA");
    const source = page.locator(".cm-content");
    const generate = async (prompt) => {
      if (prompt) await field("Prompt").fill(prompt);
      await click("Genera");
      await page
        .getByRole("button", { name: "Rigenera", exact: true })
        .waitFor();
    };
    await click("Modifica");
    const configure = async () => {
      await click("Impostazioni");
      await click("Assistente IA");
    };
    await configure();
    if (process.env.MARK3_OLLAMA) {
      page.setDefaultTimeout(190000);
      await click("Carica modelli");
      await field("Modelli disponibili").selectOption(process.env.MARK3_OLLAMA);
      await click("Chiudi");
      await click("Assistente IA");
      await field("Risultato").selectOption("mermaid");
      await field("Tipo diagramma").selectOption("flowchart");
      await generate("Crea un flowchart TD con due soli nodi, Inizio e Fine.");
      console.log("Ollama", (await result.inputValue()).slice(0, 200));
      await page.getByAltText("Anteprima IA").waitFor({ timeout: 8000 });
      await click("Inserisci al cursore");
      assert.ok((await source.innerText()).includes("mermaid"));
      page.setDefaultTimeout(12000);
      await source.focus();
      await key("Control+z");
      assert.ok(!(await source.innerText()).includes("mermaid"));
      await configure();
    }
    await field("Server IA").selectOption("openai");
    assert.equal(await field("URL base API").isEditable(), false);
    assert.equal(await field("URL base API").inputValue(), "https://api.openai.com/v1");
    await field("Chiave API").fill("fake-secret-openai");
    await field("Modello").fill("custom-model");
    await field("Server IA").selectOption("anthropic");
    assert.equal(await field("Chiave API").inputValue(), "");
    assert.equal(await field("URL base API").inputValue(), "https://api.anthropic.com/v1");
    await click("Chiudi");
    await click("Assistente IA");
    await field("Prompt").fill("Test");
    assert.ok(await page.getByRole("button", { name: "Genera", exact: true }).isDisabled());
    await click("Chiudi");
    await configure();
    await field("Server IA").selectOption("openai");
    assert.equal(await field("Chiave API").inputValue(), "fake-secret-openai");
    assert.equal(await field("Modello").inputValue(), "custom-model");
    await field("Server IA").selectOption("dgx");
    await field("URL base API").fill("http://192.168.10.5:8000/v1");
    await field("Modello").fill("spark-model");
    await click("Chiudi");
    await configure();
    assert.equal(await field("Modello").inputValue(), "spark-model");
    await field("Server IA").selectOption("local");
    await field("URL base API").fill("https://example.invalid/v1");
    await click("Carica modelli");
    await page.getByText(/Usa localhost/).waitFor();
    await field("URL base API").fill(base + "/redirect");
    await click("Carica modelli");
    await page.getByText(/Reindirizzamento bloccato/).waitFor();
    assert.equal(calls.length, 1);
    await field("URL base API").fill(base + "/v1");
    await field("Chiave API").fill("fake-secret");
    await click("Carica modelli");
    await page.getByText("2 modelli disponibili").waitFor();
    assert.equal(await field("Modello").inputValue(), "test-llm");
    assert.ok(
      !(await page.evaluate(() =>
        JSON.stringify(localStorage).includes("fake-secret"),
      )),
    );
    await click("Ricerca vettoriale");
    assert.equal(await field("Server embedding").inputValue(), "ollama");
    await click("Chiudi");
    await click("Assistente IA");
    assert.equal(await field("Server IA").count(), 0);
    await field("Prompt").fill("WAIT");
    await click("Genera");
    await click("Interrompi");
    await page.getByText(/Richiesta annullata/).waitFor();
    await generate("Scrivi un titolo");
    assert.equal(await result.inputValue(), "## Bozza");
    assert.ok(!calls.at(-1).raw.includes("Riservato"));
    assert.equal(calls.at(-1).key, "Bearer fake-secret");
    await click("Inserisci al cursore");
    assert.ok((await source.innerText()).includes("## Bozza"));
    await source.focus();
    await key("Control+z");
    await click("Verifica Markdown");
    await page
      .locator(".finding-row")
      .filter({ hasText: "MD018" })
      .getByRole("button", { name: "Correggi con IA" })
      .click();
    await generate();
    assert.ok(!calls.at(-1).raw.includes("Riservato"));
    await click("Applica correzione");
    assert.ok((await source.innerText()).includes("# Titolo"));
    await key("F7");
    await page
      .locator(".spell-error")
      .filter({ hasText: "casaa" })
      .click({ button: "right" });
    await click("Suggerisci correzione con IA");
    await generate();
    assert.ok(
      calls.at(-1).raw.includes("Una casaa.") &&
        !calls.at(-1).raw.includes("Riservato"),
    );
    await click("Applica correzione");
    assert.ok((await source.innerText()).includes("Una casa."));
    await click("Mermaid");
    await click("Genera con IA");
    await generate("Genera diagramma");
    await page.getByAltText("Anteprima IA").waitFor();
    await click("Usa nell’editor Mermaid");
    assert.ok(
      (await field("Codice Mermaid").inputValue()).startsWith("flowchart"),
    );
    await field("Codice Mermaid").fill("nonsense");
    await click("Correggi con IA");
    await generate();
    assert.ok(calls.at(-1).raw.includes("nonsense"));
    await page.getByAltText("Anteprima IA").waitFor();
    await click("Usa nell’editor Mermaid");
    await click("Inserisci diagramma");
    assert.ok((await source.innerText()).includes("flowchart TD"));
    assert.equal(
      await fs.readFile(path.join(sample, "README.md"), "utf8"),
      original,
    );
    assert.deepEqual(errors, []);
    console.log(
      "IA OK: profili, modello, annullamento, contesto, correzioni, Mermaid, nessun salvataggio automatico",
    );
  } catch (e) {
    console.error((await page.locator("body").innerText()).slice(-1200));
    throw e;
  } finally {
    server.close();
    server.closeAllConnections();
    await app.evaluate(({ app }) => app.exit()).catch(() => {});
  }
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
