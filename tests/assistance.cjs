const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-assist-"));
  const sample = path.join(dir, "sample");
  await fs.mkdir(sample);
  const original =
    "#Titolo\n\nArchitettura\n\n[Destinazione]()\n\n~~~md\n#test";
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
  page.setDefaultTimeout(5000);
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
    await key("Control+g");
    const go = page.locator("#goto");
    await go.fill("99");
    await key("Enter");
    await page.getByText("Inserisci una riga da 1 a 8").waitFor();
    await go.fill("3:4");
    await key("Enter");
    await page.locator("footer").getByText("Riga 3 / 8 · Col 4").waitFor();
    const gutter = page.locator(".cm-lineNumbers");
    await gutter.waitFor();
    await click("Impostazioni");
    await page.getByLabel("Numeri di riga").uncheck();
    await gutter.waitFor({ state: "hidden" });
    await page.getByLabel("Numeri di riga").check();
    await key("Escape");
    await gutter.waitFor();
    await key("Control+Shift+m");
    await page.locator(".finding").filter({ hasText: "MD018" }).waitFor();
    assert.equal(
      await page.locator(".finding").filter({ hasText: "MD018" }).count(),
      1,
    );
    await page.locator(".finding").filter({ hasText: "MD042" }).click();
    await page.locator("footer").getByText("Riga 5 / 8").waitFor();
    await page.getByText(/Possibile blocco di codice/).waitFor();
    if (process.env.MARK3_SCREENSHOT)
      await page.screenshot({ path: process.env.MARK3_SCREENSHOT });
    await replace("# Titolo\n\nArchitettura");
    await page.getByText("Nessun problema Markdown rilevato").waitFor();
    await click("Chiudi verifica");
    await key("Control+End");
    await key("Enter");
    await page.keyboard.type("Arch");
    await page
      .locator(".cm-tooltip-autocomplete")
      .getByText("Architettura")
      .waitFor();
    await page.waitForTimeout(140);
    await key("Tab");
    assert.equal(
      await source.locator(".cm-line").last().textContent(),
      "Architettura",
    );
    await key("Enter");
    await page.keyboard.type("/tabe");
    await page
      .locator(".cm-tooltip-autocomplete")
      .getByText("/tabella")
      .waitFor();
    await page.waitForTimeout(140);
    await key("Enter");
    await source.getByText("Colonna A", { exact: false }).first().waitFor();
    await page.keyboard.insertText("Nome");
    await key("Tab");
    await page.keyboard.insertText("Età");
    assert((await source.innerText()).includes("| Nome | Età |"));
    await key("Escape");
    await key("Control+End");
    await key("Enter");
    await key("Control+Space");
    await page
      .locator(".cm-tooltip-autocomplete")
      .getByText("/mermaid")
      .waitFor();
    await key("Escape");
    await page.keyboard.type("[[Serv");
    await page
      .locator(".cm-tooltip-autocomplete")
      .getByText("Servizi.md")
      .waitFor();
    await key("Escape");
    await replace("\x60\x60\x60");
    await key("Control+End");
    await page.keyboard.type("mer");
    await page
      .locator(".cm-tooltip-autocomplete")
      .getByText("mermaid")
      .waitFor();
    await key("Escape");
    await replace("# Testo\n\nSeconda riga");
    await click("Live");
    await click("Vai alla riga…");
    await go.fill("1");
    await key("Enter");
    await page
      .locator("footer")
      .getByText(/Riga 1 \/ .*Col 1$/)
      .waitFor();
    assert.deepEqual(errors, []);
    assert.equal(
      await fs.readFile(path.join(sample, "README.md"), "utf8"),
      original,
    );
    console.log(
      "Numeri, goto, controllo Markdown, completamento parole, snippet e WikiLink OK",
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
