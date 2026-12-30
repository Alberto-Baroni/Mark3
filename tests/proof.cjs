const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-proof-"));
  const sample = path.join(dir, "sample");
  await fs.mkdir(sample);
  const original =
    "---\nlang: it-IT\n---\nUna casaa.\n\n`casaa` $casaa$ [[casaa]] https://casaa.it\n\n~~~js\ncasaa\n~~~";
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
    await key("F7");
    const mark = page.locator(".spell-error");
    await mark.first().waitFor();
    assert.equal(await mark.count(), 1);
    await click("Chiudi correttore");
    await mark.click({ button: "right" });
    await page
      .locator(".proof")
      .getByRole("button", { name: "casa", exact: true })
      .click();
    await mark.waitFor({ state: "detached" });
    assert.ok((await source.innerText()).includes("Una casa."));
    const settings = () => click("Impostazioni correttore");
    const closeSettings = () => page.getByRole("dialog", { name: "Impostazioni" })
      .getByRole("button", { name: "Chiudi", exact: true }).click();
    const lang = page.getByLabel("Lingua documento");
    const english = page.getByRole("checkbox", { name: "English US" });
    const caps = page.getByRole("checkbox", { name: "Ignora sigle maiuscole" });
    await replace("Questa dashboard UI SDK casaa");
    await page.locator(".proof").getByText("Riga 1 · casaa").waitFor();
    assert.equal(await lang.count(), 0);
    await click("Impostazioni");
    assert.equal(await lang.locator("option:checked").innerText(), "Auto · Italiano");
    assert.ok(await english.isChecked());
    assert.ok(await caps.isChecked());
    assert.deepEqual(await mark.allTextContents(), ["casaa"]);
    await page.getByRole("combobox", { name: "Lingue per" }).selectOption("default");
    await english.uncheck();
    await closeSettings();
    await mark.filter({ hasText: /^dashboard$/ }).waitFor();
    await settings();
    assert.ok(!(await english.isChecked()));
    await english.check();
    await mark.filter({ hasText: /^dashboard$/ }).waitFor({ state: "detached" });
    await english.uncheck();
    await closeSettings();
    await mark.filter({ hasText: /^dashboard$/ }).waitFor();
    for (const [code, word] of Object.entries({
      "en-US": "house",
      "en-GB": "house",
      "de-DE": "Haus",
      "fr-FR": "maison",
      "es-ES": "casa",
      "it-IT": "casa",
    })) {
      await settings();
      await lang.selectOption(code);
      await closeSettings();
      await replace(word + " zzzqqq");
      await page.locator(".proof").getByText("Riga 1 · zzzqqq").waitFor();
      assert.equal(await mark.count(), 1);
    }
    await click("+ Repository");
    await page.locator(".proof").getByText("0 segnalazioni").waitFor();
    await replace("Questa dashboard lookup workflow query zzzqqq casaa");
    await mark.filter({ hasText: /^dashboard$/ }).waitFor();
    await settings();
    await english.check();
    await page.locator(".proof").getByText("Riga 1 · casaa").waitFor();
    assert.deepEqual(await mark.allTextContents(), ["casaa"]);
    await page
      .locator(".proof")
      .getByRole("button", { name: "casa", exact: true })
      .waitFor();
    await click("Usa per repository");
    await english.uncheck();
    await mark.filter({ hasText: /^dashboard$/ }).waitFor();
    await click("Ripristina lingue aggiuntive");
    assert.ok(await english.isChecked());
    await page.locator(".proof").getByText("Riga 1 · casaa").waitFor();
    assert.deepEqual(await mark.allTextContents(), ["casaa"]);
    await caps.uncheck();
    await closeSettings();
    await replace("UI SDK casaa ZzzXxx");
    await mark.filter({ hasText: /^SDK$/ }).waitFor();
    assert.deepEqual(await mark.allTextContents(), ["UI", "SDK", "casaa", "ZzzXxx"]);
    await settings();
    await caps.check();
    await page.locator(".proof").getByText("Riga 1 · casaa").waitFor();
    assert.deepEqual(await mark.allTextContents(), ["casaa", "ZzzXxx"]);
    await caps.uncheck();
    await closeSettings();
    await mark.filter({ hasText: /^SDK$/ }).waitFor();
    await replace("Questa è una una prova.");
    const jar = path.resolve(
      process.env.MARK3_LT ||
        "release/LanguageTool-6.6/languagetool-commandline.jar",
    );
    if (require("node:fs").existsSync(jar)) {
      await app.evaluate(({ dialog }, jar) => {
        dialog.showOpenDialog = async () => ({
          filePaths: [jar],
          canceled: false,
        });
      }, jar);
      await settings();
      await click("Configura LanguageTool");
      await page.getByRole("button", { name: "Disattiva LanguageTool" }).waitFor();
      await closeSettings();
      await click("Verifica grammatica");
      await page.locator(".grammar-error").waitFor();
      await page
        .locator(".proof")
        .getByRole("button", { name: "una", exact: true })
        .click();
      assert.equal(await source.innerText(), "Questa è una prova.");
      await settings();
      await click("Disattiva LanguageTool");
      await closeSettings();
      console.log("LanguageTool OK");
    }
    await click("Chiudi correttore");
    await key("Control+End");
    await key("Control+f");
    const search = page.locator('.cm-search input[name="search"]');
    const replacement = page.locator('.cm-search input[name="replace"]');
    await search.fill("prova");
    await replacement.fill("esempio");
    await click("Mermaid");
    const preview = page.getByAltText("Anteprima Mermaid");
    await preview.waitFor();
    // Inert suppresses hit testing even when a panel is painted on top.
    const inFront = await search.evaluate((field) => {
      const main = field.closest("main");
      const a = field.getBoundingClientRect();
      const b = document.querySelector(".diagram").getBoundingClientRect();
      const left = Math.max(a.left, b.left), right = Math.min(a.right, b.right);
      const top = Math.max(a.top, b.top), bottom = Math.min(a.bottom, b.bottom);
      if (left >= right || top >= bottom) return false;
      const inert = main.inert;
      try {
        main.inert = false;
        return !!document.elementFromPoint((left + right) / 2, (top + bottom) / 2)?.closest(".diagram");
      } finally {
        main.inert = inert;
      }
    });
    assert.ok(inFront, "La ricerca copre la finestra Mermaid");
    await click("Annulla");
    assert.equal(await search.inputValue(), "prova");
    assert.equal(await replacement.inputValue(), "esempio");
    await click("Chiudi ricerca");
    await click("Mermaid");
    await preview.waitFor();
    const code = page.getByRole("textbox", { name: "Codice Mermaid" });
    await code.fill("nonsense");
    await page.locator(".diagram pre").waitFor();
    assert.ok(await page.getByText("Inserisci diagramma").isDisabled());
    await code.fill("flowchart LR\n A --> B");
    await preview.waitFor();
    await click("Inserisci diagramma");
    await click("Lettura");
    await page.locator("article figure img").waitFor();
    await click("Mermaid");
    await click("Sequenza");
    await preview.waitFor();
    await click("Aggiorna diagramma");
    await click("Modifica");
    assert.equal((await source.innerText()).match(/mermaid/g).length, 1);
    assert.ok((await source.innerText()).includes("sequenceDiagram"));
    await source.click();
    await key("Control+z");
    assert.ok((await source.innerText()).includes("flowchart LR"));
    assert.deepEqual(errors, []);
    console.log("Hunspell, Markdown, lingue e diagrammi OK");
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
