const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-resize-"));
  const sample = path.join(dir, "sample");
  await fs.mkdir(sample);
  const original =
    "---\nlang: it-IT\n---\nUna casaa.\n\n`casaa` $casaa$ [[casaa]] https://casaa.it\n\n~~~js\ncasaa\n~~~";
  await fs.writeFile(path.join(sample, "README.md"), original +
    Array.from({ length: 60 }, (_, i) => "\n\n## Voce " + i + "\n\nTesto.").join(""));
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

    const bar = (n) => page.locator(".divider-" + n);
    const size = async (n) =>
      bar(n).evaluate((el) => {
        const t = el.classList.contains("divider-outline")
          ? el.nextElementSibling
          : el.previousElementSibling;
        return el.classList.contains("rows") ? t.offsetHeight : t.offsetWidth;
      });
    async function move(n, x, y) {
      const b = await bar(n).boundingBox();
      const before = await size(n);
      const a = b.x + b.width / 2,
        c = b.y + b.height / 2;
      await page.mouse.move(a, c);
      await page.mouse.down();
      await page.mouse.move(a + x, c + y, { steps: 6 });
      await page.mouse.up();
      const after = await size(n);
      console.log(n, before, after);
      assert.ok(
        Math.abs(after - before - (n === "outline" ? -x : x || y)) <= 2,
        n,
      );
    }
    await click("Live");
    await key("Control+f");
    const initial = await size("search");
    await move("search", 0, 72);
    await click("Chiudi ricerca");
    await key("Control+f");
    assert.equal(await size("search"), initial + 72);
    await bar("search").dblclick();
    assert.equal(await size("search"), initial);
    await move("search", 0, -36);
    await bar("search").focus();
    await key("ArrowDown");
    assert.equal(await size("search"), initial - 26);
    for (let j = 0; j < 20; j++) await key("Shift+ArrowUp");
    assert.ok((await size("search")) >= 46);
    for (let j = 0; j < 20; j++) await key("Shift+ArrowDown");
    assert.ok((await page.locator(".cm-scroller").boundingBox()).height > 100);
    await key("Home");
    await click("Chiudi ricerca");
    await move("repository", 50, 0);
    await move("outline", 40, 0);
    await click("Affianca");
    const source = page.locator(".source .cm-scroller");
    const preview = page.locator(".workspace > section");
    await click("Sincronizza scorrimento");
    await source.evaluate(el => el.scrollTop = 1000);
    await page.waitForFunction(() => document.querySelector(".workspace > section").scrollTop > 500);
    await move("source", 55, 0);
    await preview.evaluate(el => el.scrollTop = el.scrollHeight);
    await page.waitForFunction(() => {
      const el = document.querySelector(".source .cm-scroller");
      return Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop) <= 1;
    });
    await click("Sincronizza scorrimento");
    await preview.evaluate(el => new Promise(resolve => {
      el.addEventListener("scroll", () => requestAnimationFrame(() => resolve()), { once: true });
      el.scrollTop = 0;
    }));
    assert.ok(await source.evaluate(el => el.scrollTop > 500));
    await key("F7");
    await move("proof", 0, 35);
    await click("Verifica Markdown");
    await move("check", 0, 50);
    await click("Mermaid");
    await move("diagram", 70, 0);
    await click("Annulla");
    const width = await size("repository");
    await page.reload();
    await bar("repository").waitFor();
    assert.equal(await size("repository"), width);
    assert.deepEqual(errors, []);
    console.log("Resize OK");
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
