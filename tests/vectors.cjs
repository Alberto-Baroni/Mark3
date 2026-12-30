const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-vectors-"));
  const sample = path.join(dir, "sample");
  await fs.mkdir(path.join(sample, "guide"), { recursive: true });
  await fs.writeFile(
    path.join(sample, "README.md"),
    "# Orto\n\nI pomodori maturano in estate.",
  );
  const passage =
    "# Accesso\n\nSe hai smarrito la password usa il link di recupero inviato alla casella email.";
  await fs.writeFile(path.join(sample, "guide", "account.md"), passage);
  const real = process.env.MARK3_EMBED;
  let calls = [];
  const server = require("node:http").createServer(async (req, res) => {
    if (req.url === "/v1/models")
      return res.end(JSON.stringify({ data: [{ id: "mock-embed" }, { id: "test" }] }));
    let body = "";
    for await (const part of req) body += part;
    const input = JSON.parse(body);
    calls.push(input);
    if (req.url === "/v1/embeddings")
      return res.end(
        JSON.stringify({
          data: input.input
            .map((text, index) => ({
              index,
              embedding: text.includes("Orto") ? [0, 1] : [1, 0],
            }))
            .reverse(),
        }),
      );
    res.end(
      JSON.stringify({
        choices: [
          { message: { content: "Usa il link di recupero [1]. [99]" } },
        ],
      }),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const profile = "--user-data-dir=" + path.join(dir, "profile");
  const app = await launchItalian(
    process.argv[2]
      ? { executablePath: path.resolve(process.argv[2]), args: [profile] }
      : { args: [".", profile] },
  );
  const page = await app.firstWindow();
  const errors = [];
  page.setDefaultTimeout(real ? 190000 : 12000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 320));
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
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
    await page.locator("article h1").waitFor();
    await click("Impostazioni");
    if (!real) {
      await click("Assistente IA");
      await page.getByLabel("Server IA", { exact: true }).selectOption("openai");
      await page.getByLabel("Chiave API", { exact: true }).fill("fake-key");
    }
    await click("Ricerca vettoriale");
    const ui = page.locator(".vectors");
    const field = (name) => page.getByLabel(name, { exact: true });
    if (!real) {
      await field("Server embedding").selectOption("local");
      await field("URL embedding").fill(
        "http://127.0.0.1:" + server.address().port + "/v1",
      );
      await click("Carica modelli");
      await page.getByText("2 modelli disponibili").waitFor();
      assert.equal(await field("Modello embedding").inputValue(), "mock-embed");
      assert.equal(await field("Modello chat").inputValue(), "test");
    } else await field("Modello embedding").fill(real);
    const chat = real && process.env.MARK3_CHAT;
    await field("Modello chat").fill(chat || "test");
    await click("Chiudi");
    await click("Ricerca vettoriale");
    assert.equal(await field("Server embedding").count(), 0);
    if (!real) {
      const cloud = ui.getByRole("checkbox", { name: /Invia domanda ed estratti a OpenAI/ });
      assert.equal(await cloud.isChecked(), false);
      await cloud.check();
      await ui.getByText(/Chat · gpt-4.1-mini/).waitFor();
      await click("Chiudi");
      await click("Ricerca vettoriale");
      assert.equal(await cloud.isChecked(), false);
    }
    await click("Indicizza documento");
    await ui.getByText(/1 file · 1 passaggio/).waitFor();
    await click("Aggiorna repository");
    await ui.getByText(/2 file · 2 passaggi/).waitFor();
    await click("Aggiorna repository");
    await ui.getByText("File aggiornati · 0").waitFor();
    if (!real) assert.equal(calls.length, 2);
    await field("Domanda").fill(
      "Non ricordo le credenziali, come posso entrare nel mio profilo?",
    );
    await click("Cerca");
    const first = ui.locator(".vector-result button").first();
    await first.waitFor();
    console.log(
      await first.innerText(),
      await ui.locator(".vector-result small").first().innerText(),
    );
    assert.ok((await first.innerText()).includes("guide/account.md"));
    if (process.env.MARK3_SHOTS)
      await page.screenshot({
        path: path.join(process.env.MARK3_SHOTS, "vettori.png"),
      });
    if (!real) {
      await field("Domanda").fill("Come accedo?");
      await click("Chiedi alla chat");
      await ui.getByText("[fonte non valida]", { exact: true }).waitFor();
      assert.ok(calls.at(-1).messages[1].content.includes("guide/account.md"));
      await ui.locator(".vector-answer button").first().click();
    } else if (chat) {
      await field("Domanda").fill("Come recupero la password smarrita? Cita la fonte tra parentesi quadre.");
      await click("Chiedi alla chat");
      const answer = ui.locator(".vector-answer").first();
      await answer.waitFor();
      console.log(await answer.innerText());
      await answer.locator("button").first().click();
    } else await first.click();
    await page.locator(".cm-content").waitFor();
    assert.ok(
      (await page.locator(".cm-content").innerText()).includes("password"),
    );
    await click("Ricerca vettoriale");
    await ui.getByText(/2 file · 2 passaggi/).waitFor();
    await click("Chiudi");
    await click("Impostazioni");
    await click("Ricerca vettoriale");
    assert.equal(await field("Modello chat").inputValue(), chat || "test");
    await click("Archiviazione");
    const storage = page.locator(".maintenance");
    await storage.getByText(/indice attivo è protetto/).waitFor();
    assert.deepEqual(await storage.locator("b").allTextContents(), ["1", "2", "2"]);
    await storage.getByLabel("Limite (MB)").fill("250");
    await click("Salva preferenze");
    await storage.getByText(/Preferenze salvate/).waitFor();
    await click("Compatta database");
    await storage.getByText(/^Indici rimossi: 0/).waitFor();
    await click("Chiudi");
    await click("Impostazioni");
    await click("Archiviazione");
    await storage.getByText(/250 MB/).waitFor();
    await click("Pulisci ora");
    await storage.getByText(/^Indici rimossi: 0/).waitFor();
    await click("Gestisci indici");
    const entry = storage.locator(".index-entry");
    await entry.getByText(/Ultimo utilizzo/).waitFor();
    assert.ok((await entry.innerText()).includes(sample));
    assert.ok((await entry.innerText()).includes(real || "mock"));
    await entry.getByRole("button", { name: "Elimina" }).click();
    await storage.getByText("Annulla", { exact: true }).click();
    await entry.getByRole("button", { name: "Elimina" }).click();
    await click("Conferma eliminazione");
    await storage.getByText("Nessun indice salvato.").waitFor();
    await click("Torna alla manutenzione");
    assert.deepEqual(await storage.locator("b").allTextContents(), ["0", "0", "0"]);
    assert.equal(await fs.readFile(path.join(sample, "guide", "account.md"), "utf8"), passage);
    await click("Chiudi");
    assert.deepEqual(errors, []);
    console.log(
      "Embedding, aggiornamento incrementale, ricerca semantica e apertura della fonte OK",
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
