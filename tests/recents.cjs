const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");

async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-recents-"));
  const repo = path.join(dir, "sample");
  const file = path.join(repo, "README.md");
  await fs.mkdir(repo);
  await fs.writeFile(file, "# Prova");
  for (const restart of [false, true]) {
    const app = await launchItalian({
      args: [".", "--user-data-dir=" + path.join(dir, "profile")],
    });
    try {
      const page = await app.firstWindow();
      page.setDefaultTimeout(6000);
      const click = (name) => page.getByRole("button", { name, exact: true }).first().click();
      await app.evaluate(({ dialog }, repo) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [repo] });
      }, repo);
      if (!restart) {
        await click("Apri repository");
        await page.locator("article").waitFor();
      }
      await click("Recenti");
      const menu = page.locator("#recents");
      await menu.getByTitle(file).waitFor();
      assert.equal(await menu.locator(".recent-row").count(), 2);
      if (restart) {
        await menu.getByTitle(file).click();
        await page.locator("article").waitFor();
        await click("Recenti");
        await menu.getByTitle(repo, { exact: true }).click();
        await page.locator(".repo-name").getByText("sample").waitFor();
        await click("Recenti");
        await click("Rimuovi dai recenti README.md");
        await menu.getByText("Nessun file recente").waitFor();
        assert.equal(await fs.readFile(file, "utf8"), "# Prova");
        await page.keyboard.press("Escape");
        for (const width of [840, 941, 1101, 1201, 1320]) {
          await page.setViewportSize({ width, height: 600 });
          const overflow = await page.locator("header").evaluate((h) => h.scrollWidth - h.clientWidth);
          console.log(width, overflow);
        }
      }
    } finally {
      await app.evaluate(({ app }) => app.exit()).catch(() => {});
      if (app.process().exitCode === null)
        await new Promise((done) => app.process().once("exit", done));
    }
  }
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
