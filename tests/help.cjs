const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-help-"));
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
    const help = page.getByRole("dialog", { name: "Guida di Mark3" });
    const find = help.getByRole("searchbox");
    const entries = help.locator(".help-entry");
    const snapshot = async (name) => {
      if (process.env.MARK3_SHOTS)
        await page.screenshot({
          path: path.join(process.env.MARK3_SHOTS, name + ".png"),
        });
    };
    await page.getByRole("button", { name: "Guida", exact: true }).waitFor();
    await page.locator(".app:not([inert])").waitFor();
    await key("F1");
    await find.waitFor();
    assert.ok(await find.evaluate((el) => el === document.activeElement));
    assert.ok((await entries.count()) > 20);
    await snapshot("guida");
    await find.fill("Ctrl+S");
    assert.equal(await entries.count(), 1);
    assert.equal(await entries.locator("strong").innerText(), "Salva");
    await find.fill("Ctrl + Shift + M");
    assert.equal(await entries.count(), 1);
    assert.ok((await entries.innerText()).includes("Verifica Markdown"));
    await find.fill("regex");
    assert.ok((await entries.innerText()).includes("$2 $1"));
    await find.fill("inesistenteab");
    await click("Mostra tutta la guida");
    assert.ok((await entries.count()) > 45);
    await click("IA e MCP");
    await help.getByText("Custom OpenAI API", { exact: true }).waitFor();
    await key("Control+f");
    await page.keyboard.type("alt+clic");
    assert.ok((await entries.innerText()).includes("Più cursori"));
    await key("Control+n");
    await key("Escape");
    assert.equal(await page.locator(".tabs").count(), 0);
    await click("Guida");
    await click("Chiudi guida");
    await click("Nuovo");
    await page.locator(".cm-content").focus();
    await page.keyboard.insertText("Prova");
    await key("F1");
    await find.waitFor();
    await key("F1");
    await help.waitFor({ state: "detached" });
    await page.keyboard.insertText(" ok");
    assert.equal(await page.locator(".cm-content").innerText(), "Prova ok");
    await click("Tema scuro");
    await click("Mermaid");
    const code = page.locator("textarea[aria-label='Codice Mermaid']");
    await code.fill("flowchart LR\n A --> B");
    await key("F1");
    await help.getByText("Crea un diagramma Mermaid").waitFor();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(850, 615),
    );
    await page.waitForTimeout(300);
    await snapshot("guida-scura");
    assert.ok(
      await help
        .locator(".help-results")
        .evaluate((el) => el.scrollWidth === el.clientWidth),
    );
    await key("Escape");
    assert.equal(await code.inputValue(), "flowchart LR\n A --> B");
    assert.deepEqual(errors, []);
    console.log(
      "Guida, F1, filtri, ricerca, ripristino focus e pannelli contestuali OK",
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
