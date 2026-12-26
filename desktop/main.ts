import { app, BrowserWindow, dialog, ipcMain, Menu } from "electron";
import { realpath } from "node:fs/promises";
import { join, dirname, basename, relative, isAbsolute, sep } from "node:path";
import { scan, read, Library } from "./repository";
import { setupLlm } from "./llm";
import { setupVectors } from "./vectorService";
import { setupMcp } from "./mcp";
import { language } from "./language";
import { features } from "./features";
import { Drafts, normalize, encode, inspect, replace } from "./storage";

if (!app.requestSingleInstanceLock()) app.quit();
else
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    const win = new BrowserWindow({
      width: 1320,
      height: 840,
      minWidth: 840,
      minHeight: 520,
      backgroundColor: "#f6f7fa",
      webPreferences: {
        preload: join(__dirname, "preload.js"),
        sandbox: true,
        spellcheck: false,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    app.on("second-instance", () => {
      if (win.isMinimized()) win.restore();
      win.focus();
    });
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
    ipcMain.handle("choose", async (_, single: boolean) => {
      const result = await dialog.showOpenDialog(win, {
        properties: [single ? "openFile" : "openDirectory"],
        filters: single ? filters : [],
      });
      if (result.canceled) return;
      const selected = await realpath(result.filePaths[0]);
      const root = single ? dirname(selected) : selected;
      pending = {
        root,
        library: await scan(root, single ? basename(selected) : undefined),
        single,
      };
      return pending.library;
    });
    ipcMain.handle("activate", () => {
      stopMcp();
      stopVectors();
      current = pending;
      pending = undefined;
      open.clear();
      activate();
    });
    ipcMain.handle("read", async (_, id: string, key: string) => {
      if (!current) throw Error("Apri un repository");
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
            throw Error("Usa un file .md o .markdown");
        }
        for (const [k, d] of open)
          if (k !== key && relative(d.file, file) === "")
            throw Error("Destinazione già aperta in un’altra scheda");
        const same = prior && relative(prior.file, file) === "";
        const raw = encode(text, prior?.raw ?? "");
        if (Buffer.byteLength(raw) > 10 * 1024 * 1024)
          throw Error("Documento oltre 10 MiB");
        const expected = same ? Buffer.from(prior.raw) : await inspect(file);
        if (!same && expected) {
          const { response } = await dialog.showMessageBox(win, {
            type: "warning",
            message: "Sostituire " + file + "?",
            buttons: ["Annulla", "Sostituisci"],
            cancelId: 0,
            defaultId: 0,
          });
          if (response !== 1) return;
        }
        if (same) {
          const canonical = await realpath(file).catch(() => null);
          if (!canonical || relative(file, canonical) !== "")
            throw Error("Percorso modificato o rimosso. Usa Salva con nome.");
        }
        await replace(file, raw, expected);
        open.set(key, { file, raw });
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
            message: "Salvare le modifiche a " + name + "?",
            buttons: ["Salva", "Scarta", "Annulla"],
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
    return win.loadFile(join(app.getAppPath(), "dist/index.html"));
  });
app.on("window-all-closed", () => app.quit());
