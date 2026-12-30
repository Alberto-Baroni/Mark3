const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-images-"));
  const sample = path.join(dir, "sample");
  await fs.mkdir(sample);
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  await fs.writeFile(
    path.join(sample, "test image.png"),
    Buffer.from(png, "base64"),
  );
  await fs.writeFile(path.join(dir, "outside.png"), Buffer.from(png, "base64"));
  const original = [
    "![Logo](https://example.invalid/logo.png)",
    "![Remota](//example.invalid/icon.png)",
    "![Locale](test%20image.png?v=2#logo)",
    "![Radice](/test%20image.png)",
    "![Integrata](data:image/png;base64," + png + ")",
    "![Assente](missing.png)",
    "![Fuori](../outside.png)",
  ].join("\n\n");
  await fs.writeFile(path.join(sample, "README.md"), original);
  await fs.writeFile(path.join(sample, "Servizi.md"), "# API");
  const profile = "--user-data-dir=" + path.join(dir, "profile");
  const app = await launchItalian(
    process.argv[2]
      ? { executablePath: path.resolve(process.argv[2]), args: [profile] }
      : { args: [".", profile] },
  );
  let log = "";
  app.process().stderr.on("data", (data) => (log += data));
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
  const remote = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) remote.push(r.url());
  });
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
    for (let n = 0; n < 2; n++) {
      await page.waitForFunction(
        () => document.querySelectorAll("article .problem").length >= 4,
      );
      assert.equal(await page.locator("article img").count(), 3);
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll("article img")).every(
          (i) => i.naturalWidth === 1,
        ),
      );
      const feedback = await page.locator("article").innerText();
      assert.match(feedback, /Logo · Immagine esterna non disponibile offline/);
      assert.match(feedback, /Assente · Immagine non trovata/);
      assert.match(feedback, /Fuori · Immagine fuori/);
      if (n === 0) {
        await click("Affianca");
        await page.locator(".cm-content").click();
        await page.keyboard.press("Control+End");
        await page.keyboard.insertText("\n\nAggiornamento");
        await page.locator("article").getByText("Aggiornamento").waitFor();
      }
    }
    const blocked = await page.evaluate(async () =>
      Promise.all(
        [
          "https://example.invalid/x.png",
          "%2f%2fserver/x.png",
          "%2e%2e/outside.png",
        ].map((p) => window.mark3.image("README.md", p, "")),
      ),
    );
    assert.ok(blocked.every((r) => r.error));
    assert.deepEqual(remote, []);
    assert.deepEqual(errors, []);
    assert.doesNotMatch(log, /Error occurred in handler for 'image'/);
    console.log(
      "Immagini locali, incorporate, remote, mancanti e fuori repository OK",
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
