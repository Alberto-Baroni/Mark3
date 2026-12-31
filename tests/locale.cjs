const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { resolveLanguage } = require("../build/locale");

async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-locale-"));
  const profile = "--user-data-dir=" + dir;
  try {
    for (const [current, next] of [["system", "en"], ["en", "it"], ["it", "system"], ["system", null]]) {
      const app = await _electron.launch(process.argv[2]
        ? { executablePath: path.resolve(process.argv[2]), args: [profile] }
        : { args: [".", profile] });
      try {
        const page = await app.firstWindow({ timeout: 20000 });
        page.setDefaultTimeout(12000);
        const system = await app.evaluate(({ app }) => app.getPreferredSystemLanguages()[0] || app.getLocale());
        const lang = resolveLanguage(system, current);
        const en = lang === "en";
        const click = name => page.getByRole("button", { name, exact: true }).click();
        await click(en ? "Settings" : "Impostazioni");
        assert.equal(await page.locator("html").getAttribute("lang"), lang);
        const select = page.getByRole("combobox", { name: en ? "Interface language" : "Lingua dell’interfaccia" });
        assert.equal(await select.inputValue(), current);
        if (next) {
          await select.selectOption(next);
          await page.getByText(en ? /next start Mark3/ : /prossimo avvio di Mark3/).waitFor();
        }
        await click(en ? "Close" : "Chiudi");
        await click(en ? "Help" : "Guida");
        await page.getByLabel(en ? "Search help" : "Cerca nella guida").fill(en ? "open repository" : "apri repository");
        await page.locator(".help-entry strong").getByText(en ? "Open repository" : "Apri repository", { exact: true }).waitFor();
        const check = en ? "Check for updates" : "Verifica aggiornamenti";
        assert.equal(await page.getByRole("button", { name: check }).count(), 0);
        await click(en ? "Close help" : "Chiudi guida");
        await click(en ? "Settings" : "Impostazioni");
        await click(check);
        if (process.platform === "linux") {
          await page.getByText(/Linux.*GitHub Releases/).waitFor();
          assert.equal(await page.locator(".updates button").count(), 0);
        } else await page.getByText(en ? "Update source" : "Origine degli aggiornamenti").waitFor();
        await click(en ? "Close" : "Chiudi");
        await click(en ? "New" : "Nuovo");
        await click(en ? "Find and replace" : "Cerca e sostituisci");
        await page.getByPlaceholder(en ? "Find in document" : "Cerca nel documento").waitFor();
        await page.keyboard.press("Escape");
        await page.locator(".cm-content").focus();
        await page.keyboard.insertText("#Title");
        await click(en ? "Check Markdown" : "Verifica Markdown");
        await page.locator(".finding").filter({ hasText: en ? "Add a space" : "Aggiungi uno spazio" }).waitFor();
        console.log({ system, current, lang, next });
      } finally {
        await app.evaluate(({ app }) => app.exit()).catch(() => {});
      }
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
