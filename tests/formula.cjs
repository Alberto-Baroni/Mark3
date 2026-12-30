const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");

async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-formula-"));
  const app = await launchItalian({
    args: [".", "--user-data-dir=" + path.join(dir, "profile")],
  });
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(8000);
    page.on("pageerror", e => console.error(e.message));
    page.on("console", m => { if (m.type() === "error") console.error(m.text().slice(0,200)); });
    const click = name => page.getByRole("button", { name, exact: true }).first().click();
    const key = k => page.keyboard.press(k);
    const input = page.locator(".equation-input .cm-content");
    const doc = page.locator("main .cm-content").first();
    await click("Nuovo");
    await doc.waitFor();
    await click("Formula");
    const field = page.locator("math-field");
    await field.waitFor();
    await click("Frazione");
    await key("1");
    assert.ok(await page.getByText("Inserisci formula").isDisabled());
    await key("Tab");
    await key("2");
    assert.equal(await field.evaluate(el => el.value), "\\frac12");
    await page.locator(".equation-output svg").waitFor();
    await click("Inserisci formula");
    assert.equal(await doc.innerText(), "$\\frac12$");
    await click("Formula");
    await click("LaTeX");
    assert.equal(await input.innerText(), "\\frac12");
    await key("Control+a");
    await click("Frazione");
    await page.keyboard.insertText("1");
    await key("Tab");
    await page.keyboard.insertText("2");
    await page.locator(".equation-output svg").waitFor();
    assert.equal(await input.innerText(), "\\frac{1}{2}");
    await click("Aggiorna formula");
    assert.equal(await doc.innerText(), "$\\frac{1}{2}$");
    await key("ArrowLeft");
    await click("Formula");
    await field.waitFor();
    await click("LaTeX");
    await key("Control+a");
    await page.keyboard.insertText("\\sqrt{");
    await page.locator(".equation-output [role=alert]").waitFor();
    assert.ok(await page.getByText("Aggiorna formula").isDisabled());
    await page.keyboard.insertText("x}");
    await click("Blocco");
    await page.locator(".equation-output svg").waitFor();
    await key("Control+Enter");
    await input.waitFor({ state: "detached" });
    assert.equal(await doc.innerText(), "$$\n\\sqrt{x}\n$$");
    await click("Formula");
    await click("LaTeX");
    assert.equal(await input.innerText(), "\\sqrt{x}");
    await click("Annulla");
    await doc.focus();
    await key("Control+z");
    assert.equal(await doc.innerText(), "$\\frac{1}{2}$");
    await click("Lettura");
    await page.locator("article .formula svg").waitFor();
    await click("Formula");
    await click("Frazione");
    await click("Radice");
    await key("x");
    await key("Tab");
    await key("3");
    const nested = await field.evaluate(el => el.value);
    assert.match(nested, /\\frac.*\\sqrt.*x.*3/);
    assert.ok(!nested.includes("placeholder"));
    await page.locator(".equation-output svg").waitFor();
    await click("Inserisci formula");
    await page.locator("article .formula svg").nth(1).waitFor();
    await page.locator("article .formula svg").nth(1).dblclick();
    assert.equal(await field.evaluate(el => el.value), nested);
    await click("Annulla");
    await click("Modifica");
    await doc.focus();
    await key("Control+a");
    await page.keyboard.insertText("Prima $x$ e seconda $x$.\n\nFine");
    await click("Affianca");
    const second = page.locator('article .formula[data-tex="x"] svg').nth(1);
    await second.dblclick();
    await field.waitFor();
    assert.equal(await page.locator(".equation select").inputValue(), "1");
    await page.locator("math-field:focus").waitFor();
    await key("Control+a");
    await key("y");
    assert.equal(await field.evaluate(el => el.value), "y");
    await page.locator('.equation-output [data-tex="y"]').waitFor();
    await click("Aggiorna formula");
    assert.match(await doc.innerText(), /Prima \$x\$ e seconda \$y\$/);
    await doc.focus();
    await key("Control+End");
    await click("Live");
    await page.locator('.live-block .formula[data-tex="y"] svg').dblclick();
    assert.equal(await field.evaluate(el => el.value), "y");
    await click("Annulla");
    await click("Modifica");
    await doc.focus();
    await key("Control+a");
    await page.keyboard.insertText("Prima $x$ e seconda $x$.\n\n$$\na+b\n$$\n\n`$z$`");
    async function doubleClickChar(line, offset) {
      const point = await doc.locator(".cm-line").nth(line).evaluate((el, index) => {
        const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (nodes.nextNode()) {
          const node = nodes.currentNode;
          if (index < node.length) {
            const range = document.createRange();
            range.setStart(node, index);
            range.setEnd(node, index + 1);
            const rect = range.getBoundingClientRect();
            return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
          }
          index -= node.length;
        }
        throw Error("Carattere non trovato");
      }, offset);
      await page.mouse.dblclick(point.x, point.y);
    }
    await doubleClickChar(0, 1);
    assert.equal(await page.evaluate(() => getSelection().toString().trim()), "Prima");
    await doubleClickChar(6, 2);
    assert.equal(await field.count(), 0);
    await doubleClickChar(0, 21);
    await field.waitFor();
    await page.locator('.equation-output [data-tex="x"]').waitFor();
    await page.locator("math-field:focus").waitFor();
    assert.equal(await page.locator(".equation select").inputValue(), "1");
    await key("Control+a");
    await key("q");
    await page.locator('.equation-output [data-tex="q"]').waitFor();
    await click("Aggiorna formula");
    assert.match(await doc.innerText(), /Prima \$x\$ e seconda \$q\$/);
    await doubleClickChar(3, 1);
    assert.equal(await field.evaluate(el => el.value), "a+b");
    await click("Annulla");
    await doubleClickChar(4, 1);
    assert.equal(await field.evaluate(el => el.value), "a+b");
    await click("Annulla");
    console.log("Editor di formule OK");
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => {});
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
