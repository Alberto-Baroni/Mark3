const launchItalian = require("./launchItalian.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");

async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-open-"));
  const first = path.join(dir, "prima prova.md");
  const second = path.join(dir, "seconda.MARKDOWN");
  await fs.writeFile(first, "# Prima");
  await fs.writeFile(second, "# Seconda");
  const folder = path.join(dir, "Appunti senza Git");
  const nested = "Guida/Parte 1/Dettagli/nota.MD";
  await fs.mkdir(path.dirname(path.join(folder, nested)), { recursive: true });
  await fs.writeFile(path.join(folder, "README.md"), "# Indice");
  await fs.writeFile(path.join(folder, nested), "# Dettagli");
  await fs.writeFile(path.join(folder, "Guida/nota.markdown"), "# Guida");
  await fs.writeFile(path.join(folder, "Guida/altro.txt"), "testo");
  const instance = await launchItalian({
    args: [".", "--user-data-dir=" + path.join(dir, "profile"), first],
  });
  try {
    const page = await instance.firstWindow();
    page.setDefaultTimeout(6000);
    const heading = text => page.locator("article h1").getByText(text).waitFor();
    await heading("Prima");
    const launch = name => instance.evaluate(({ app }, [name, dir]) => {
      app.emit("second-instance", {}, ["electron", ".", name], dir, {});
    }, [name, dir]);
    await launch(path.basename(second));
    await heading("Seconda");
    await instance.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, folder);
    await page.locator("header").getByRole("button", { name: "Apri repository" }).click();
    await heading("Indice");
    assert.equal(await page.locator(".file-item:visible").count(), 3);
    const note = page.locator(".file-item").getByText("nota.MD", { exact: true });
    await page.locator("aside summary").filter({ hasText: "Guida" }).click();
    await note.waitFor({ state: "hidden" });
    await page.getByPlaceholder("Filtra percorsi…").fill("parte 1");
    await note.click();
    await heading("Dettagli");
    await launch(path.basename(folder));
    await heading("Indice");
    await note.waitFor();
    const session = await page.context().newCDPSession(page);
    async function drop(file) {
      for (const type of ["dragEnter", "dragOver", "drop"]) {
        await session.send("Input.dispatchDragEvent", {
          type, x: 400, y: 300, data: { items: [], files: [file], dragOperationsMask: 1 },
        });
      }
    }
    await drop(first);
    await heading("Prima");
    await drop(folder);
    await heading("Indice");
    await note.waitFor();
    await drop(first);
    await heading("Prima");
    await page.getByRole("button", { name: "Modifica", exact: true }).click();
    await page.locator(".cm-content").click();
    await page.keyboard.insertText("bozza");
    await instance.evaluate(({ dialog }) => {
      dialog.cancelled = new Promise(resolve => {
        dialog.showMessageBox = async () => {
          resolve(true);
          return { response: 2 };
        };
      });
    });
    await launch(first);
    await launch(second);
    assert.ok(await instance.evaluate(({ dialog }) => Promise.race([
      dialog.cancelled, new Promise(resolve => setTimeout(() => resolve(false), 5000)),
    ])));
    await page.locator(".app:not([inert])").waitFor();
    assert.match(await page.locator(".cm-content").innerText(), /bozza/);
    assert.equal(await page.locator(".tabs div").count(), 1);
  } finally {
    await instance.evaluate(({ app }) => app.exit()).catch(() => {});
    if (instance.process().exitCode === null)
      await new Promise(done => instance.process().once("exit", done));
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
