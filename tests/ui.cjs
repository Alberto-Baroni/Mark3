const launchItalian = require("./launchItalian.cjs");
const assert = require("node:assert/strict");
const path = require("node:path");

const fs = require("node:fs/promises");
async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-"));
  const profile = path.join(dir, "profile");
  const args = [".", "--user-data-dir=" + profile];
  const repo = path.join(dir, "repo");
  await fs.mkdir(repo);
  const launch = (exe) =>
    launchItalian(
      exe
        ? {
            executablePath: path.resolve(exe),
            args: args.slice(1),
            timeout: 15000,
          }
        : { args, timeout: 15000 },
    );
  const app = await launch(process.argv[2]);
  try {
    const page = await app.firstWindow();
    // Keep physical pointer movements from interrupting Playwright's CDP drags.
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setIgnoreMouseEvents(true),
    );
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const pick = (file) =>
      app.evaluate(({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [file],
        });
      }, file);
    const guide = path.join(dir, "guide");
    await fs.mkdir(path.join(guide, "docs"), { recursive: true });
    const git = (...args) =>
      require("node:child_process").execFileSync("git", args, {
        cwd: guide, windowsHide: true,
      });
    git("init", "-q");
    await fs.mkdir(path.join(guide, ".docs"));
    await fs.writeFile(path.join(guide, ".docs/città privata.md"), "# Bozza");
    await fs.copyFile(
      "docs/requisiti.md",
      path.join(guide, "docs/requisiti.md"),
    );
    await fs.writeFile(
      path.join(guide, "README.md"),
      "# Mark3\n\n[Requisiti](docs/requisiti.md)",
    );
    await fs.writeFile(path.join(guide, ".docs/versionato.md"), "# Versionato");
    git("add", "-f", "README.md", ".docs/versionato.md");
    const commit = () =>
      git("-c", "user.name=Test", "-c", "user.email=test@example.org",
        "commit", "-qm", "Test");
    commit();
    await fs.appendFile(path.join(guide, "README.md"), "\n\nModifica");
    await fs.writeFile(path.join(guide, ".gitignore"), ".docs/\n");
    await pick(guide);
    await page.getByText("Apri repository", { exact: true }).first().click();
    const ignored = page.locator(".file-item[data-ignored]");
    await ignored.waitFor();
    assert.equal(await ignored.textContent(), "città privata.md");
    assert.match(await ignored.getAttribute("title"), /Ignorato da Git/);
    const color = (button) =>
      button.locator("span").evaluate((el) => getComputedStyle(el).color);
    const folder = page.locator("summary[data-ignored]");
    assert.equal(await folder.innerText(), ".docs");
    assert.equal(await folder.evaluate((el) => getComputedStyle(el).color), await color(ignored));
    const normal = await color(page.locator('.file-item[title=".docs/versionato.md"]'));
    assert.notEqual(await color(ignored), normal);
    const changed = page.locator(".file-item[data-modified]");
    assert.equal(await changed.textContent(), "README.md");
    assert.notEqual(await color(changed), normal);
    assert.notEqual(await color(changed), await color(ignored));
    const fresh = page.locator(".file-item[data-untracked]");
    assert.equal(await fresh.textContent(), "requisiti.md");
    assert.match(await fresh.getAttribute("title"), /Non tracciato da Git/);
    assert.ok(["rgb(22, 112, 59)", "rgb(117, 218, 153)"].includes(await color(fresh)));
    git("add", "README.md");
    await fs.writeFile(path.join(guide, ".gitignore"), "!*.md\n");
    await ignored.waitFor({ state: "detached" });
    await folder.waitFor({ state: "detached" });
    assert.equal(await changed.textContent(), "README.md");
    const added = page.locator(".file-item").filter({ hasText: "città privata.md" });
    assert.equal(await added.getAttribute("data-untracked"), "true");
    git("add", ".docs/città privata.md");
    await page.locator(".file-item[data-modified]").filter({ hasText: "città privata.md" }).waitFor();
    commit();
    await changed.first().waitFor({ state: "detached" });
    assert.equal(await color(added), normal);
    await page.locator("article a").getByText("Requisiti").click();
    await page.locator("article nav button").first().click();
    assert.equal(await page.locator(".tabs div").count(), 2);
    assert.equal(await page.locator("article table").count(), 1);
    assert.equal(await page.locator("article input:disabled").count(), 2);
    await page.locator("article .footnotes").waitFor();
    await page.getByText("Tema scuro").click();
    await page.locator(".dark").waitFor();
    await page.locator("article a").getByText("pagina iniziale").click();
    await page.locator("article h1").getByText("Mark3").waitFor();
    assert.equal(await page.locator(".tabs div").count(), 2);
    await page.getByLabel("Chiudi README.md").click();
    await page.locator("article table").waitFor();
    await pick(path.join(guide, "README.md"));
    await page.getByText("Apri file", { exact: true }).click();
    await page.locator("article a").getByText("Requisiti").click();
    await page.getByRole("alert").waitFor();

    const a = path.join(repo, "a.md"),
      b = path.join(repo, "b.md"),
      c = path.join(repo, "c.md");
    await fs.writeFile(a, "\ufeff# Uno\r\n");
    await fs.writeFile(b, "# Due");
    await pick(repo);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await click("Apri repository");
    await page.locator("article h1").getByText("Uno").waitFor();
    await click("Modifica");
    const keys = (key) => page.keyboard.press(key);
    await click("Nuovo");
    const source = page.locator(".cm-content");
    await page.keyboard.insertText("a123z\nb456z\nc789z\n\n# Fine");
    for (const [mode, vertical] of [
      ["Modifica", false],
      ["Affianca", false],
      ["Live", false],
      ["Live", true],
    ]) {
      await click(mode);
      if (mode === "Live") await page.locator(".live-block").first().waitFor();
      await page.keyboard.down("Alt");
      try {
        const lines = source.locator(".cm-line");
        await lines.filter({ hasText: "a123z" }).waitFor();
        // Let CodeMirror measure the source after the Live widgets disappear.
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve(true)),
              ),
            ),
        );
        const points = await lines.evaluateAll(
          (rows, vertical) =>
            [0, 2].map((row, i) => {
              const range = document.createRange();
              range.selectNodeContents(rows[row]);
              const box = range.getBoundingClientRect();
              return {
                x: box.left + box.width * (i && !vertical ? 0.8 : 0.2),
                y: box.top + box.height / 2,
              };
            }),
          vertical,
        );
        await page.mouse.move(points[0].x, points[0].y);
        await page.mouse.down();
        await page.mouse.move(points[1].x, points[1].y, { steps: 8 });
        // Chromium can coalesce mouse moves until the next display frame.
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve(true)),
              ),
            ),
        );
        await page.mouse.up();
      } finally {
        await page.keyboard.up("Alt");
      }
      await keys("x");
      assert.deepEqual(
        (await source.locator(".cm-line").allTextContents()).slice(0, 3),
        vertical ? ["ax123z", "bx456z", "cx789z"] : ["axz", "bxz", "cxz"],
        mode,
      );
      await keys("Control+z");
      await keys("Control+End");
      if (vertical) continue;
      await keys("Control+Home");
      await page.keyboard.down("Alt");
      try {
        await source.locator(".cm-line").filter({ hasText: "b456z" }).waitFor();
        const points = await source.locator(".cm-line").evaluateAll((rows) =>
          [0, 1, 2].map((row) => {
            const range = document.createRange();
            range.selectNodeContents(rows[row]);
            const box = range.getBoundingClientRect();
            return {
              x: box.left + (box.width * (row + 1)) / 5,
              y: box.top + box.height / 2,
            };
          }),
        );
        for (const { x, y } of points) await page.mouse.click(x, y);
        // Toggle only the middle cursor off.
        await page.mouse.click(points[1].x, points[1].y);
      } finally {
        await page.keyboard.up("Alt");
      }
      await keys("y");
      assert.deepEqual(
        (await source.locator(".cm-line").allTextContents()).slice(0, 3),
        ["yay123z", "b456z", "c78y9z"],
        mode + " Alt+clic",
      );
      await keys("Control+z");
      await source.locator(".cm-line").filter({ hasText: "b456z" }).click();
      await keys("Home");
      await keys("w");
      await keys("Control+a");
      assert.deepEqual(
        (await source.locator(".cm-line").allTextContents()).slice(0, 3),
        ["a123z", "wb456z", "c789z"],
        mode + " clic singolo",
      );
      await keys("Control+z");
      await keys("Control+End");
    }
    await click("Modifica");
    await keys("Control+h");
    const panel = page.locator(".cm-search");
    const query = panel.locator("input[name=search]");
    await query.fill("[abc](\\d+)z");
    assert.equal(await panel.locator("output").innerText(), "0 risultati");
    await panel.locator("select").selectOption("regex");
    assert.equal(await panel.locator("output").innerText(), "3 risultati");
    await query.fill("(");
    assert(await panel.locator("button[name=replaceAll]").isDisabled());
    await query.fill("([abc])(\\d+)z");
    await panel.locator("input[name=replace]").fill("$2-$1");
    await panel.locator("button[name=replaceAll]").click();
    assert.deepEqual(
      (await source.locator(".cm-line").allTextContents()).slice(0, 3),
      ["123-a", "456-b", "789-c"],
    );
    await keys("Escape");
    await source.focus();
    await keys("Control+z");
    assert.equal(await source.locator(".cm-line").nth(1).textContent(), "b456z");
    await keys("Control+Home");
    await keys("Control+f");
    await panel.locator("select").selectOption("text");
    await query.fill("B456Z");
    await panel.locator("input[name=case]").check();
    assert.equal(await panel.locator("output").innerText(), "0 risultati");
    await panel.locator("input[name=case]").uncheck();
    await panel.locator("input[name=word]").check();
    await panel.locator("input[name=replace]").fill("singolo");
    await panel.locator("button[name=next]").click();
    await panel.locator("button[name=replace]").click();
    assert.equal(
      await source.locator(".cm-line").nth(1).textContent(),
      "singolo",
    );
    await keys("Escape");
    await source.focus();
    await keys("Control+z");
    await keys("Control+a");
    await keys("Backspace");
    await keys("Control+w");
    await page.locator(".app:not([inert])").waitFor();
    const append = async (text) => {
      await page.locator(".cm-content").click();
      await keys("Control+End");
      await page.keyboard.insertText(text);
    };
    await keys("Control+s");
    await page.locator(".app:not([inert])").waitFor();
    assert.equal(await fs.readFile(a, "utf8"), "\ufeff# Uno\r\n");
    await append("Bozza uno");
    await click("Affianca");
    await page.locator("article p").getByText("Bozza uno").waitFor();
    await click("b.md");
    await click("Modifica");
    await append(" modificato");
    await click("● a.md");
    await page.locator(".cm-content").getByText("Bozza uno").waitFor();
    await keys("Control+f");
    await page.locator(".cm-search input").first().waitFor();
    await page.locator(".cm-search input[name=search]").fill("Bozza");
    await page.locator(".cm-search input[name=replace]").fill("Cambio");
    await page.locator(".cm-search button[name=replaceAll]").click();
    await page.locator("article p").getByText("Cambio uno").waitFor();
    await keys("Escape");
    await page.locator(".cm-content").click();
    await keys("Control+z");
    await page.locator("article p").getByText("Bozza uno").waitFor();
    await keys("Control+s");
    await page.locator(".app:not([inert])").waitFor();
    assert.equal(await fs.readFile(a, "utf8"), "\ufeff# Uno\r\nBozza uno");
    await click("● b.md");
    await fs.writeFile(b, "esterno");
    await click("Salva");
    await page
      .getByRole("alert")
      .getByText(/modificato o rimosso/)
      .waitFor();
    assert.equal(await fs.readFile(b, "utf8"), "esterno");
    await app.evaluate(({ dialog }, c) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: c });
      dialog.showMessageBox = async () => ({ response: 2 });
    }, c);
    await click("Chiudi b.md");
    await page.locator(".app:not([inert])").waitFor();
    await click("Salva con nome");
    await page.locator("aside").getByText("c.md").waitFor();
    assert.equal(await fs.readFile(c, "utf8"), "# Due modificato");
    await keys("Control+n");
    await append("Test di recupero");
    await page.waitForFunction(() =>
      document.querySelector("footer").innerText.includes("Modifiche"),
    );
    const draftDir = await app.evaluate(({ app }) => app.getPath("userData"));
    for (let i = 0; i < 50; i++) {
      if (
        (await fs.readdir(path.join(draftDir, "drafts"))).some((f) =>
          f.endsWith(".json"),
        )
      )
        break;
      await page.waitForTimeout(100);
    }
    assert.deepEqual(errors, []);
    await Promise.all([
      app.waitForEvent("close", { timeout: 5000 }),
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].destroy(),
      ),
    ]);

    console.log("Electron UI OK");
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => {});
  }
  const again = await launch(process.argv[3] ?? process.argv[2]);
  try {
    const page = await again.firstWindow();
    await page.locator(".notice").waitFor({ timeout: 5000 });
    await page
      .locator(".cm-content")
      .getByText("Test di recupero")
      .waitFor({ timeout: 5000 });
    await again.evaluate(({ dialog, BrowserWindow }) => {
      dialog.showMessageBox = async () => ({ response: 1 });
      BrowserWindow.getAllWindows()[0].close();
    });
    await again.waitForEvent("close", { timeout: 5000 });
    console.log("Recupero OK");
  } finally {
    await again.evaluate(({ app }) => app.exit()).catch(() => {});
  }
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
