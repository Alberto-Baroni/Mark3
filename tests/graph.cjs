const launchItalian = require("./launchItalian.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-graph-"));
  const repo = path.join(dir, "repo");
  await fs.mkdir(repo);
  const files = Array.from({ length: 300 }, (_, i) => "Doc" + i + ".md");
  for (const file of files) await fs.writeFile(path.join(repo, file), "# Test");
  const links = files.slice(0, 80).map(file => "[Doc](" + file + ")");
  links.push("[Mancante](" + "percorso/".repeat(25) + "file.md)");
  await fs.writeFile(path.join(repo, "README.md"), "# Index\n" + links.join("\n"));
  const app = await launchItalian({ args: [".", "--user-data-dir=" + path.join(dir, "profile")] });
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(15000);
    await app.evaluate(({ dialog }, repo) => {
      dialog.showOpenDialog = async () => ({ filePaths: [repo], canceled: false });
    }, repo);
    const click = name => page.getByRole("button", { name, exact: true }).first().click();
    await click("Apri repository");
    await page.locator("article h1").waitFor();
    await click("Grafo");
    await click("Repository (301)");
    await page.locator(".graph canvas").first().waitFor();
    await page.getByLabel("Solo con link interrotti").check();
    await page.locator(".graph-list button").click();
    await page.locator(".graph-center summary").click();
    assert.equal(await page.locator(".graph-column").last().locator("button").count(), 80);
    assert.equal(await page.locator(".graph-center li").count(), 1);
    for (const selector of [".panel", ".graph-center", ".graph-list"]) {
      assert(await page.locator(selector).evaluateAll(items => items.every(el => el.scrollWidth <= el.clientWidth)), selector);
    }
    await page.locator(".graph-list button").last().click();
    await page.locator(".graph-column").first().getByText("README.md").waitFor();
    console.log("Grafo OK");
  } finally {
    await app.close();
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 8 });
  }
}
test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
