const { _electron } = require("playwright");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");

async function test() {
  const root = await fs.mkdtemp(path.resolve(".test-updates-ui-"));
  const profile = "--user-data-dir=" + path.join(root, "profile");
  const release = path.resolve("release");
  const current = require("../package.json").version;
  const manifest = await fs.readFile(path.join(release, "mark3-update.json"), "utf8");
  assert.equal(JSON.parse(JSON.parse(manifest).payload).version, current);
  // A throwaway Electron shell simulates the previous version. Never run the installer.
  await fs.writeFile(path.join(root, "package.json"), JSON.stringify({
    name: "mark3-test", version: "1.0.0", main: "index.cjs",
  }));
  await fs.writeFile(path.join(root, "index.cjs"), 'require("../build/main.js");');
  for (const old of [true, false]) {
    const app = await _electron.launch(old ? { args: [root, profile] } :
      { executablePath: path.resolve("release/win-unpacked/Mark3.exe"), args: [profile] });
    try {
      const page = await app.firstWindow({ timeout: 20000 });
      page.setDefaultTimeout(20000);
      const click = name => page.getByRole("button", { name, exact: true }).click();
      await app.evaluate(({ dialog, BrowserWindow }, release) => {
        BrowserWindow.getAllWindows()[0].setIgnoreMouseEvents(true);
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [release] });
      }, release);
      await click("Guida");
      await page.getByRole("button", { name: /Verifica aggiornamenti/ }).click();
      if (old) {
        await click("Scegli cartella…");
        await page.getByText(release, { exact: true }).waitFor();
        await click("Verifica ora");
        await click("Scarica aggiornamento");
        await page.getByText(/Installer verificato/).waitFor({ timeout: 60000 });
        assert.equal(await page.getByText("Installa e riavvia").count(), 0);
        await page.getByLabel("Verifica all’avvio").click();
        await page.locator(".updates input:checked").waitFor();
        console.log("New release, local download and installation guard OK");
      } else {
        await page.getByText("Mark3 è aggiornato.").waitFor();
        assert.equal(await page.getByLabel("Verifica all’avvio").isChecked(), true);
        await app.evaluate(({ session }, text) => {
          session.fromPartition("mark3-updates").fetch = async url => {
            if (url !== "https://github.com/Alberto-Baroni/Mark3/releases/latest/download/mark3-update.json")
              throw Error("URL inatteso");
            return { ok: true, url, body: new Response(text).body };
          };
        }, manifest);
        await click("GitHub Releases");
        await page.getByText(/Alberto-Baroni\/Mark3/).waitFor();
        await click("Verifica ora");
        await page.getByText("Mark3 è aggiornato.").waitFor();
        console.log("Startup check, saved settings and mocked GitHub release OK");
      }
    } finally {
      await app.evaluate(({ app }) => app.exit()).catch(() => {});
    }
  }
  await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
}
test().catch(error => { console.error(error); process.exitCode = 1; });
