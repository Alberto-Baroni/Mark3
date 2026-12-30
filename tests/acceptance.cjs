const launchItalian = require("./launchItalian.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-"));
  console.log(dir);
  const repo = path.join(dir, "sample");
  await fs.cp("examples", repo, { recursive: true });
  const profile = "--user-data-dir=" + path.join(dir, "profile");
  const app = await launchItalian(
    process.argv[2]
      ? { executablePath: path.resolve(process.argv[2]), args: [profile] }
      : { args: [".", profile] },
  );
  const page = await app.firstWindow({ timeout: 15000 }).catch(async (e) => {
    await app.evaluate(({ app }) => app.exit()).catch(() => {});
    throw e;
  });
  const errors = [];
  page.setDefaultTimeout(7000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 240));
  });
  page.on("dialog", async (d) => {
    console.log("Avviso", d.message());
    await d.accept();
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  try {
    await app.evaluate(({ dialog }, repo) => {
      dialog.showOpenDialog = async () => ({
        filePaths: [repo],
        canceled: false,
      });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, repo);
    await click("Apri repository");
    await page.locator("article h1").waitFor();
    await page.locator("article figure img").waitFor();
    await page.locator("article .formula svg").first().waitFor();
    await page.locator("article pre.shiki").waitFor();
    const example = page.locator('article img[alt="Esempio"][src^="data:image/svg+xml"]');
    await example.waitFor();
    await example.evaluate((image) => image.decode());
    for (const ext of ["svg", "png"]) {
      const graphic = path.join(dir, "flow." + ext);
      await app.evaluate(({ dialog }, graphic) => {
        dialog.showSaveDialog = async () => ({
          filePath: graphic,
          canceled: false,
        });
      }, graphic);
      await click(ext.toUpperCase());
      for (let i = 0; i < 50; i++) {
        if ((await fs.stat(graphic).catch(() => null))?.size > 500) break;
        await page.waitForTimeout(100);
      }
      assert((await fs.stat(graphic)).size > 500);
    }
    await page.locator("article a").getByText("il contratto").click();
    await page.locator("article h1").getByText("Servizi").waitFor();
    await page.locator("article a").getByText("Ritorna al flusso").click();
    await page.screenshot({ path: path.join(dir, "lettura.png") });
    await click("Live");
    await page.locator(".live-block").first().waitFor();
    await page.screenshot({ path: path.join(dir, "live.png") });
    await page.locator(".live-block h1").first().click();
    await page
      .locator(".cm-line")
      .filter({ hasText: "# Guida al sistema" })
      .waitFor();
    await click("Impostazioni");
    await page.getByLabel("Focus", { exact: true }).check();
    await page.getByLabel("Macchina da scrivere").check();
    await click("Chiudi");
    await page.locator(".live-block.faded").first().waitFor();
    await click("Lettura");
    await page
      .getByPlaceholder("Cerca testo", { exact: false })
      .fill("tag:tecnica energia");
    await page.locator(".hits button").getByText("README.md").waitFor();
    await fs.writeFile(path.join(repo, "Extra.md"), "Riavvio esterno");
    await page
      .getByPlaceholder("Cerca testo", { exact: false })
      .fill("riavvio");
    await page.locator(".hits button").getByText("Extra.md").waitFor();
    await fs.unlink(path.join(repo, "Extra.md"));
    await page
      .locator(".hits button")
      .getByText("Extra.md")
      .waitFor({ state: "detached" });
    await click("Grafo");
    const flow = page.locator(".graph-flow");
    await flow.getByRole("button", { name: "Apri documento" }).waitFor();
    await page.locator(".graph-tools button", { hasText: "Repository" }).click();
    await page.locator(".graph canvas").first().waitFor();
    await page.getByRole("searchbox", { name: "Cerca nel grafo" }).fill("moduli/servizi");
    await page.locator(".graph-list button").click();
    await flow.locator(".graph-center").getByText("Servizi.md").waitFor();
    await flow.locator(".graph-column").first().getByText("README.md").click();
    assert.equal(await flow.locator(".graph-column").last().getByText("Servizi.md").count(), 1);
    await click("Chiudi");
    await click("Esporta");
    await click("Tutto il repository");
    await page.getByText("Copertina", { exact: true }).click();
    await page.getByText("Indice", { exact: true }).click();
    await page.getByText("Numerazione", { exact: true }).click();
    const formats = ["html", "pdf", "docx", "tex", "epub", "md", "site"];
    const mobi = page.getByLabel("Formato").locator('option[value="mobi"]');
    assert.equal(await mobi.count(), 1);
    if (process.env.MARK3_TEST_MOBI) formats.push("mobi");
    for (const format of formats) {
      const file = path.join(
        dir,
        format + "." + (format === "site" ? "html" : format),
      );
      await app.evaluate(({ dialog }, file) => {
        dialog.showSaveDialog = async () => ({
          filePath: file,
          canceled: false,
        });
      }, file);
      await page.getByLabel("Formato").selectOption(format);
      await click("Crea documento");
      await page
        .locator("[role=status]")
        .getByText(file, { exact: true })
        .waitFor({ timeout: format === "mobi" ? 120000 : 20000 });
      const data = await fs.readFile(file);
      console.log(format, data.length);
      assert(data.length > 100);
      if (format === "html") {
        const html = data.toString();
        assert(
          html.includes('href="#c0-api"') || html.includes('href="#c1-api"'),
        );
        assert(html.includes("data:image/svg+xml"));
      }
      if (format === "pdf")
        assert.equal(data.subarray(0, 4).toString(), "%PDF");
      if (format === "mobi") {
        assert.equal(data.subarray(60, 68).toString(), "BOOKMOBI");
        const txt = path.join(dir, "mobi.txt");
        const convert = require("../build/publish").ebookConvert();
        require("node:child_process").execFileSync(convert, [file, txt], {
          windowsHide: true,
          timeout: 120000,
        });
        const text = await fs.readFile(txt, "utf8");
        assert.match(text, /Il servizio riceve un messaggio[\s\S]*Misure/);
      }
    }
    await click("Chiudi");
    await require("./check.cjs")(dir);
    const siteReady = app.waitForEvent("window", { timeout: 5000 });
    await app.evaluate(
      async ({ BrowserWindow }, file) => {
        const w = new BrowserWindow({ show: false });
        await w.loadFile(file);
      },
      path.join(dir, "site.html"),
    );
    const site = await siteReady;
    {
      await site.locator("input").fill("messaggio");
      assert.equal(await site.locator("nav a:visible").count(), 1);
      await site.close();
    }
    await click("Organizza");
    await page.getByPlaceholder("Guide/Nuovo titolo.md").fill("Indice.md");
    await click("Rinomina o sposta");
    await page.getByText("Operazione completata").waitFor();
    assert.match(
      await fs.readFile(path.join(repo, "Moduli/Servizi.md"), "utf8"),
      /Indice\.md/,
    );
    await click("Ripristina ultima operazione");
    await page.locator(".panel fieldset:not([disabled])").waitFor();
    assert.match(
      await fs.readFile(path.join(repo, "Moduli/Servizi.md"), "utf8"),
      /README\.md/,
    );
    assert.deepEqual(errors, []);
    console.log("Accettazione OK");
  } catch (e) {
    console.error((await page.locator("body").innerText()).slice(-1200));
    throw e;
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => {});
  }
  if (!process.env.MARK3_KEEP_TEST)
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 8 });
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
