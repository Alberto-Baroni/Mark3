const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");

async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-theme-"));
  const file = path.join(dir, "forest.css");
  async function launch(check) {
    const app = await launchItalian({
      args: [".", "--user-data-dir=" + path.join(dir, "profile")],
    });
    try {
      await app.evaluate(({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
      }, file);
      const page = await app.firstWindow();
      page.setDefaultTimeout(8000);
      const button = (name) => page.getByRole("button", { name, exact: true });
      const color = () => page.locator(".app").evaluate((el) =>
        getComputedStyle(el).getPropertyValue("--brand").trim(),
      );
      await button("Impostazioni").click();
      await check(page, button, color);
    } finally {
      await app.close();
    }
  }
  try {
    const css = ".app { --brand: #146044; }";
    await fs.writeFile(file, css);
    await launch(async (page, button, color) => {
      await button("Carica CSS").click();
      await page.getByText("Tema applicato e salvato").waitFor();
      assert.equal(await color(), "#146044");
    });
    await fs.unlink(file);
    await launch(async (page, button, color) => {
      assert.equal(await color(), "#146044");
      await button("Ripristina tema").click();
      assert.notEqual(await color(), "#146044");
    });
    await launch(async (page, button, color) => {
      assert.ok(await button("Ripristina tema").isDisabled());
      await fs.writeFile(file, css);
      await button("Carica CSS").click();
      await page.getByText("Tema applicato e salvato").waitFor();
      await page.keyboard.press("Shift+Escape");
      await page.reload();
      assert.notEqual(await color(), "#146044");
    });
  } finally {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
