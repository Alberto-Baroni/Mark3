const launchItalian = require("./launchItalian.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

async function test() {
  const dir = await fs.mkdtemp(path.resolve(".test-versions-"));
  const repo = path.join(dir, "sample");
  await fs.mkdir(repo);
  const git = (...args) =>
    execFileSync(
      "git",
      ["-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args],
      { cwd: repo, windowsHide: true, encoding: "utf8" },
    ).trim();
  const file = path.join(repo, "Manuale.md");
  git("init", "-b", "main");
  git("config", "user.name", "Ada");
  git("config", "user.email", "ada@example.invalid");
  const original = "# API\n\n## Accesso\n\nDurata: 30 minuti\nPorta: 443\n";
  const latest = original.replace("30", "60") + "\n## Esempi\n";
  await fs.writeFile(path.join(repo, "Guida.md"), original);
  git("add", "Guida.md");
  git("commit", "-m", "Prima versione");
  const first = git("rev-parse", "HEAD");
  git("mv", "Guida.md", "Manuale.md");
  git("commit", "-m", "Rinomina guida");
  await fs.writeFile(file, latest);
  git("commit", "-am", "Estendi durata", "--author=Bruno <b@example.invalid>");
  const last = git("rev-parse", "HEAD");
  const disk = latest + "Richiesta salvata\n";
  await fs.writeFile(file, disk);
  git("add", "Manuale.md");
  const before = git("write-tree");
  const profile = "--user-data-dir=" + path.join(dir, "profile");
  const app = await launchItalian(
    process.argv[2]
      ? { executablePath: path.resolve(process.argv[2]), args: [profile] }
      : { args: [".", profile] },
  );
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(6000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const pane = page.getByRole("dialog");
  try {
    await app.evaluate(({ dialog, BrowserWindow }, file) => {
      BrowserWindow.getAllWindows()[0].setIgnoreMouseEvents(true);
      dialog.showOpenDialog = async () => ({
        filePaths: [file],
        canceled: false,
      });
    }, file);
    await click("Apri file");
    await click("Modifica");
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText("Riga in bozza");
    await click("Git");
    await pane.getByRole("button", { name: "Storico file" }).click();
    await pane.getByText("3 commit").waitFor();
    await pane
      .locator("pre")
      .getByText(/Riga in bozza/)
      .waitFor();
    await click("Blame");
    await pane
      .locator(".attribution")
      .filter({ hasText: "Durata: 60" })
      .getByText(/Bruno/)
      .waitFor();
    await pane
      .locator(".attribution")
      .filter({ hasText: "Riga in bozza" })
      .getByText(/Modifica locale/)
      .waitFor();
    await pane
      .locator(".attribution")
      .filter({ hasText: "Porta: 443" })
      .locator("button")
      .click();
    await pane
      .locator("pre")
      .getByText(/Durata: 30/)
      .waitFor();
    await click("Confronta");
    await pane.getByLabel("Versione iniziale").selectOption(first);
    await pane.getByLabel("Versione finale").selectOption(last);
    await pane.locator(".removed").getByText("Durata: 30 minuti").waitFor();
    await pane.locator(".added").getByText("Durata: 60 minuti").waitFor();
    await pane.getByText("Solo modifiche").click();
    assert.equal(
      await pane.locator(".comparison").getByText("Porta: 443").count(),
      0,
    );
    if (process.env.MARK3_SCREENSHOT)
      await page.screenshot({ path: process.env.MARK3_SCREENSHOT });
    await click("Scambia versioni");
    await pane.locator(".added").getByText("Durata: 30 minuti").waitFor();
    await pane.getByLabel("Versione finale").selectOption("");
    await pane.locator(".added").getByText("Riga in bozza").waitFor();
    await click("Chiudi");
    await click("Storico file");
    await pane
      .locator("pre")
      .getByText(/Riga in bozza/)
      .waitFor();
    await click("Chiudi");
    await page.locator(".cm-content").getByText("Riga in bozza").waitFor();
    assert.equal(await fs.readFile(file, "utf8"), disk);
    assert.equal(git("write-tree"), before);
    assert.equal(git("rev-parse", "HEAD"), last);
    assert.deepEqual(errors, []);
    console.log("Storico, blame, confronto e stato locale OK");
  } catch (e) {
    console.error((await page.locator("body").innerText()).slice(-900));
    throw e;
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => {});
  }
  await fs.rm(dir, { force: true, recursive: true, maxRetries: 6 });
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
