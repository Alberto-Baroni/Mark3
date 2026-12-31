import { ui, setLanguage, resolveLanguage, language as uiLanguage, type Preference } from "./locale";
import { readFile, realpath, stat, writeFile } from "node:fs/promises";
import { app, BrowserWindow, dialog, ipcMain, Menu } from "electron";
import { join, dirname, basename, relative, isAbsolute, resolve, sep } from "node:path";
import { scan, read, Library } from "./repository";
import { Recents } from "./recents";
import { setupUpdates } from "./updateService";
import { setupLlm } from "./llm";
import { setupVectors } from "./vectorService";
import { setupMcp } from "./mcp";
import { language } from "./language";
import { features } from "./features";
import { Drafts, normalize, encode, inspect, replace } from "./storage";

const requests: string[] = [];
let notify: (() => void) | undefined;
function requestOpen(path: string) {
  requests.push(path);
  notify?.();
}
function openArgument(argv: string[], cwd: string) {
  const path = argv.slice(process.defaultApp ? 2 : 1).find(arg => !arg.startsWith("-"));
  if (path) requestOpen(resolve(cwd, path));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  openArgument(process.argv, process.cwd());
  app.on("second-instance", (_, argv, cwd) => {
    openArgument(argv, cwd);
    const win = BrowserWindow.getAllWindows()[0];
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    const preferencePath = join(app.getPath("userData"), "ui-language");
    const saved = (await readFile(preferencePath, "utf8").catch(() => "")).trim();
    const preference: Preference = saved === "it" || saved === "en" ? saved : "system";
    const system = app.getPreferredSystemLanguages()[0] || app.getLocale();
    setLanguage(resolveLanguage(system, preference));
    ipcMain.handle("ui-language", async (_, next: Preference) => {
      if (next !== "system" && next !== "it" && next !== "en") throw Error("Invalid language");
      await writeFile(preferencePath, next);
    });
    const win = new BrowserWindow({
      width: 1320,
      height: 840,
      minWidth: 840,
      minHeight: 520,
      show: false,
      backgroundColor: "#f6f7fa",
      webPreferences: {
        additionalArguments: ["--mark3-ui=" + uiLanguage, "--mark3-preference=" + preference],
        preload: join(__dirname, "preload.js"),
        sandbox: true,
        spellcheck: false,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    win.once("ready-to-show", () => win.show());
    ipcMain.on("listen-files", () => {
      notify = () => win.webContents.send("file-request");
      requests.forEach(notify);
    });
    ipcMain.on("drop-file", (_, path: string) => requestOpen(path));
    win.webContents.session.webRequest.onBeforeRequest(
      { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
      (_, done) => done({ cancel: true }),
    );
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.on("close", (e) => {
      if (win.webContents.isCrashed()) return;
      e.preventDefault();
      win.webContents.send("closing");
    });
    ipcMain.on("exit", () => win.destroy());
    const drafts = new Drafts(join(app.getPath("userData"), "drafts"));
    const open = new Map<string, { file: string; raw: string }>();
    type Session = { root: string; library: Library; single: boolean };
    let current: Session | undefined, pending: Session | undefined;
    setupLlm(win);
    const stopVectors = setupVectors(win, () => current);
    const stopMcp = setupMcp(win, () => current);
    language(win, () => current);
    const activate = features(win, () => current, open);
    const filters = [{ name: "Markdown", extensions: ["md", "markdown"] }];
    const recents = new Recents(join(app.getPath("userData"), "recent.json"));
    function describe(path: string, single: boolean) {
      const id = single && current
        ? relative(current.root, path).split(sep).join("/")
        : undefined;
      const key = single
        ? [...open].find(([, doc]) => relative(doc.file, path) === "")?.[0]
        : undefined;
      return {
        single, path, key, name: basename(path) || path,
        id: id && current?.library.files.includes(id) ? id : undefined,
      };
    }
    ipcMain.handle("recents", () =>
      [false, true].flatMap((single) =>
        recents.list(single).map(path => describe(path, single)),
      ),
    );
    ipcMain.handle("remove-recent", (_, single: boolean, path: string) =>
      recents.update(single, path, true),
    );
    ipcMain.on("visit", (_, key: string) => {
      const doc = open.get(key);
      if (doc) recents.update(true, doc.file);
    });
    async function prepare(selected: string, single: boolean) {
      const root = single ? dirname(selected) : selected;
      const library = await scan(root, single ? basename(selected) : undefined);
      if (single) await read(root, library, basename(selected));
      pending = { root, library, single };
      return library;
    }
    ipcMain.handle("take-file", async () => {
      const file = requests.shift();
      if (!file) return;
      const path = await realpath(file);
      if ((await stat(path)).isDirectory())
        return { library: await prepare(path, false) };
      const { key, id } = describe(path, true);
      return { key, id, library: key || id ? undefined : await prepare(path, true) };
    });
    ipcMain.handle("choose", async (_, single: boolean, recent?: string) => {
      let selected: string;
      if (recent !== undefined) {
        if (!recents.list(single).includes(recent))
          throw Error(ui("Voce non presente nei recenti"));
        selected = await realpath(recent).catch(() => "");
        if (!selected || relative(recent, selected) !== "")
          throw Error(ui("Percorso non disponibile o modificato: ") + recent);
      } else {
        const result = await dialog.showOpenDialog(win, {
          properties: [single ? "openFile" : "openDirectory"],
          filters: single ? filters : [],
        });
        if (result.canceled) return;
        selected = await realpath(result.filePaths[0]);
      }
      return prepare(selected, single);
    });
    ipcMain.handle("activate", () => {
      stopMcp();
      stopVectors();
      current = pending;
      if (current && !current.single) recents.update(false, current.root);
      pending = undefined;
      open.clear();
      activate();
    });
    ipcMain.handle("read", async (_, id: string, key: string) => {
      if (!current) throw Error(ui("Apri un repository"));
      const { root, library } = current;
      const raw = await read(root, library, id);
      open.set(key, { file: await realpath(join(root, id)), raw });
      return normalize(raw);
    });
    ipcMain.handle(
      "save",
      async (_, key: string, name: string, text: string, as: boolean) => {
        const prior = open.get(key);
        let file = prior?.file;
        if (!file || as) {
          const result = await dialog.showSaveDialog(win, {
            filters,
            defaultPath:
              file ??
              join(current?.root ?? app.getPath("documents"), basename(name)),
          });
          if (result.canceled || !result.filePath) return;
          file = join(
            await realpath(dirname(result.filePath)),
            basename(result.filePath),
          );
          if (!/\.(md|markdown)$/i.test(file))
            throw Error(ui("Usa un file .md o .markdown"));
        }
        for (const [k, d] of open)
          if (k !== key && relative(d.file, file) === "")
            throw Error(ui("Destinazione già aperta in un’altra scheda"));
        const same = prior && relative(prior.file, file) === "";
        const raw = encode(text, prior?.raw ?? "");
        if (Buffer.byteLength(raw) > 10 * 1024 * 1024)
          throw Error(ui("Documento oltre 10 MiB"));
        const expected = same ? Buffer.from(prior.raw) : await inspect(file);
        if (!same && expected) {
          const { response } = await dialog.showMessageBox(win, {
            type: "warning",
            message: ui("Sostituire ") + file + "?",
            buttons: [ui("Annulla"), ui("Sostituisci")],
            cancelId: 0,
            defaultId: 0,
          });
          if (response !== 1) return;
        }
        if (same) {
          const canonical = await realpath(file).catch(() => null);
          if (!canonical || relative(file, canonical) !== "")
            throw Error(ui("Percorso modificato o rimosso. Usa Salva con nome."));
        }
        await replace(file, raw, expected);
        open.set(key, { file, raw });
        if (!same) recents.update(true, file);
        let id: string | undefined;
        if (current) {
          const rel = relative(current.root, file);
          const candidate = rel.split(sep).join("/");
          if (
            !isAbsolute(rel) &&
            rel.split(sep)[0] !== ".." &&
            (!current.single || current.library.files.includes(candidate))
          ) {
            id = candidate;
            if (!current.library.files.includes(id))
              current.library.files.push(id);
          }
        }
        return { id, name: basename(file) };
      },
    );
    ipcMain.handle(
      "confirm",
      async (_, name: string) =>
        (
          await dialog.showMessageBox(win, {
            type: "question",
            message: ui("Salvare le modifiche a ") + name + "?",
            buttons: [ui("Salva"), ui("Scarta"), ui("Annulla")],
            defaultId: 0,
            cancelId: 2,
          })
        ).response,
    );
    ipcMain.handle("recover", () => drafts.list());
    ipcMain.handle("draft", (_, key: string, data) => drafts.update(key, data));
    ipcMain.handle("forget", async (_, key: string) => {
      await drafts.update(key);
      open.delete(key);
    });
    await setupUpdates(win);
    return win.loadFile(join(__dirname, "renderer/index.html"));
  });
}
app.on("window-all-closed", () => app.quit());
