const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-controls-"));
  const sample = path.join(dir, "sample");
  await fs.cp("examples", sample, { recursive: true });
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
  try {
    await app.evaluate(({ dialog, BrowserWindow }, sample) => {
      BrowserWindow.getAllWindows()[0].setIgnoreMouseEvents(true);
      dialog.showOpenDialog = async () => ({
        filePaths: [sample],
        canceled: false,
      });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, sample);
    if (process.env.MARK3_SHOTS)
      await page.screenshot({
        path: path.join(process.env.MARK3_SHOTS, "avvio.png"),
      });
    await click("Apri repository");
    await page.locator("article").waitFor();

    const capture = async (name) => {
      await page.waitForTimeout(300);
      if (process.env.MARK3_SHOTS)
        await page.screenshot({
          path: path.join(process.env.MARK3_SHOTS, name + ".png"),
        });
      const sizes = await page
        .locator("header, .tools, .menu, aside")
        .evaluateAll((els) =>
          els.map((e) => [e.className, e.clientWidth, e.scrollWidth]),
        );
      console.log(name, sizes);
      for (const [name, w, scroll] of sizes) assert.ok(scroll <= w + 1, name);
    };
    await page.locator("article figure img").waitFor();
    await capture("lettura");
    const article = page.locator(".workspace article");
    const appearance = () => article.evaluate((el) => {
      const { maxWidth, zoom, fontSize } = getComputedStyle(el);
      return [maxWidth, zoom, fontSize];
    });
    await click("Impostazioni");
    await page.getByLabel("Tema scuro", { exact: true }).check();
    await page.locator(".app.dark").waitFor();
    await page.getByLabel("Tema scuro", { exact: true }).uncheck();
    const width = page.locator("#reading select");
    await width.selectOption({ label: "Ampia" });
    assert.deepEqual(await appearance(), ["1200px", "1", "16px"]);
    await width.selectOption({ label: "Tutta la larghezza" });
    await page.getByRole("slider", { name: "Zoom" }).press("ArrowRight");
    await page.getByRole("slider", { name: "Dimensione caratteri" }).press("ArrowUp");
    assert.deepEqual(await appearance(), ["none", "1.05", "17px"]);
    await key("Escape");
    await page.reload();
    await click("Apri repository");
    await article.waitFor();
    assert.deepEqual(await appearance(), ["none", "1.05", "17px"]);
    await click("Affianca");
    await click("Impostazioni");
    await click("Ripristina valori iniziali");
    assert.deepEqual(await appearance(), ["760px", "1", "16px"]);
    await key("Escape");
    await click("Live");
    await click("Impostazioni");
    await page.getByLabel("Focus", { exact: true }).check();
    await key("Escape");
    await click("Cerca e sostituisci");
    await capture("ricerca");
    await click("Chiudi ricerca");
    await click("Tema scuro");
    await click("Modifica");
    await capture("scuro");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(850, 615),
    );
    await capture("compatto");
    await click("Affianca");
    await capture("affianca");
    await click("Assistente IA");
    await page
      .getByLabel("Assistente IA", { exact: true })
      .filter({ has: page.locator("textarea") })
      .first()
      .waitFor();
    await click("Chiudi");
    assert.deepEqual(errors, []);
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
