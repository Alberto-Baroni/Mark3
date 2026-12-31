import { ui } from "./locale";
import { ipcMain, dialog, BrowserWindow, nativeImage } from "electron";
import { watch, FSWatcher } from "node:fs";
import * as fs from "node:fs/promises";
import {
  dirname,
  basename,
  relative,
  resolve,
  join,
  sep,
  extname,
} from "node:path";
import {
  Catalog,
  Session,
  within,
  apply,
  Change,
  collect,
  rewrite,
} from "./catalog";
import { decode } from "./links";
import { excludedName, read } from "./repository";
import { git } from "./git";
import { fileHistory } from "./fileHistory";
import { publish } from "./publish";
export function features(
  win: BrowserWindow,
  session: () => Session | undefined,
  open: Map<string, { file: string; raw: string }>,
) {
  const catalog = new Catalog();
  let watcher: FSWatcher | undefined,
    timer: NodeJS.Timeout | undefined,
    undo: Change[] = [];
  function current() {
    const s = session();
    if (!s) throw Error(ui("Apri un repository"));
    return s;
  }
  const ask = async (message: string, detail: string) =>
    (
      await dialog.showMessageBox(win, {
        message,
        detail,
        buttons: [ui("Annulla"), ui("Procedi")],
        defaultId: 0,
        cancelId: 0,
      })
    ).response === 1;
  const pick = async (extensions?: string[]) => {
    const r = await dialog.showOpenDialog(win, {
      properties: [extensions ? "openFile" : "openDirectory"],
      filters: extensions ? [{ name: "File", extensions }] : [],
    });
    if (!r.canceled) return fs.realpath(r.filePaths[0]);
  };
  let generation = 0;
  async function update() {
    const s = current(),
      g = ++generation;
    const next = new Catalog();
    try {
      const list = await next.build({ ...s });
      if (s !== session() || generation !== g) return;
      s.library.files = list.map((e) => e.id);
      catalog.db.close();
      catalog.db = next.db;
      catalog.entries = list;
      win.webContents.send("index", list, next.ignoredFolders);
    } catch (e) {
      if (!win.isDestroyed()) win.webContents.send("index-error", String(e));
    } finally {
      if (catalog.db !== next.db) next.db.close();
    }
  }
  function activate() {
    watcher?.close();
    clearTimeout(timer);
    undo = [];
    const s = current();
    void update();
    try {
      watcher = watch(s.root, { recursive: !s.single }, (_, file) => {
        if (
          file &&
          !/^\.git[\\/](index|HEAD|refs[\\/]heads[\\/].+|info[\\/]exclude)$/.test(file) &&
          (!/\.(md|markdown|gitignore)$/i.test(file) ||
            file.split(sep).some(excludedName))
        )
          return;
        clearTimeout(timer);
        timer = setTimeout(update, 450);
      });
      watcher.on("error", (e) =>
        win.webContents.send("index-error", String(e)),
      );
    } catch (e) {
      win.webContents.send("index-error", String(e));
    }
  }
  ipcMain.handle("refresh", update);
  ipcMain.handle("search", (_, q) => catalog.search(q));
  ipcMain.handle("source", (_, id) =>
    read(current().root, current().library, id),
  );
  ipcMain.handle("image", async (_, id: string, url: string, key: string) => {
    const s = session(),
      file =
        open.get(key)?.file ??
        (s?.library.files.includes(id) ? join(s.root, id) : "");
    if (!file) return { error: ui("Salva prima il documento") };
    const root =
      s && !s.single && within(s.root, file) ? s.root : dirname(file);
    const path = decode(url.split(/[?#]/, 1)[0]);
    if (
      !path ||
      /^[\\/]{2}|[\x00-\x1f]/.test(path) ||
      path.replace(/^[a-z]:[\\/]/i, "").includes(":")
    )
      return { error: ui("Percorso immagine non consentito") };
    // A single leading slash refers to the document library, never the drive root.
    const dest = path.startsWith("/")
      ? resolve(root, path.slice(1))
      : resolve(dirname(file), path);
    const outside = { error: ui("Immagine fuori dalla cartella autorizzata") };
    if (!within(root, dest)) return outside;
    try {
      const real = await fs.realpath(dest);
      if (!within(root, real)) return outside;
      const stat = await fs.stat(real);
      if (!stat.isFile() || !/\.(png|jpe?g|gif|webp|svg)$/i.test(real))
        return { error: ui("Formato immagine non supportato") };
      if (stat.size > 20 * 1024 * 1024)
        return { error: ui("Immagine oltre 20 MiB") };
      const type = extname(real)
        .slice(1)
        .toLowerCase()
        .replace(/^jpg$/, "jpeg")
        .replace(/^svg$/, "svg+xml");
      return {
        src:
          "data:image/" +
          type +
          ";base64," +
          (await fs.readFile(real)).toString("base64"),
      };
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR")
        return { error: ui("Immagine non trovata") };
      if (code === "EPERM" || code === "EACCES" || code === "ELOOP")
        return { error: ui("Immagine non accessibile") };
      throw e;
    }
  });
  ipcMain.handle("paste-image", async (_, key: string, data: ArrayBuffer) => {
    const doc = open.get(key);
    if (!doc) throw Error(ui("Salva prima il documento"));
    if (data.byteLength > 20 * 1024 * 1024)
      throw Error(ui("Immagine oltre 20 MiB"));
    const img = nativeImage.createFromBuffer(Buffer.from(data));
    if (img.isEmpty()) return;
    const location = dirname(doc.file);
    if (relative(location, await fs.realpath(location)))
      throw Error(ui("Percorso del documento cambiato"));
    const file = "immagine-" + Date.now() + ".png";
    const bytes = img.toPNG();
    if (bytes.length > 20 * 1024 * 1024) throw Error(ui("Immagine oltre 20 MiB"));
    if (await ask(ui("Salvare e inserire il PNG?"), join(location, file))) {
      await fs.writeFile(join(location, file), bytes, { flag: "wx" });
      return "![](" + file + ")";
    }
  });
  ipcMain.handle("insert", async (_, key: string) => {
    const doc = open.get(key);
    if (!doc) throw Error(ui("Salva prima il documento"));
    const file = await pick(["png", "jpg", "jpeg", "gif", "webp", "svg"]);
    if (!file) return;
    const s = session();
    if (
      !within(
        s && !s.single && within(s.root, doc.file) ? s.root : dirname(doc.file),
        file,
      )
    )
      throw Error(ui("Scegli una risorsa interna al repository"));
    return (
      "![](<" +
      relative(dirname(doc.file), file)
        .split(sep)
        .map(encodeURIComponent)
        .join("/") +
      ">)"
    );
  });
  ipcMain.handle("css", async () => {
    const file = await pick(["css"]);
    if (file && extname(file).toLowerCase() === ".css") {
      const style = await fs.readFile(file, "utf8");
      if (/@import|url\s*\(|<\/style/i.test(style))
        throw Error(ui("Il tema deve essere autonomo"));
      return style;
    }
  });
  ipcMain.handle("graphic", async (_, format: string, data: string) => {
    const ext = format === "SVG" ? "svg" : "png";
    const r = await dialog.showSaveDialog(win, {
      defaultPath: "diagramma." + ext,
    });
    if (!r.canceled && r.filePath?.toLowerCase().endsWith("." + ext))
      await fs.writeFile(
        r.filePath,
        ext === "svg" ? data : Buffer.from(data.split(",")[1], "base64"),
      );
  });
  ipcMain.handle("publish", (_, options, pages) =>
    publish(win, options, pages),
  );
  // Bind revision lookups to an open document. No paths or Git options from the renderer.
  const histories = new WeakMap<
    object,
    Awaited<ReturnType<typeof fileHistory>>
  >();
  function historyFor(key: string) {
    const doc = open.get(key);
    const history = doc && histories.get(doc);
    if (!history) throw Error(ui("Riapri lo storico del file."));
    return history;
  }
  ipcMain.handle("file-history", async (_, key: string) => {
    const doc = open.get(key);
    if (!doc) throw Error(ui("Salva prima il file in un repository Git."));
    const history = await fileHistory(doc.file);
    histories.set(doc, history);
    return { path: history.path, revisions: history.revisions };
  });
  ipcMain.handle("file-version", (_, key: string, sha: string) =>
    historyFor(key).text(sha),
  );
  ipcMain.handle("file-blame", (_, key: string, sha: string, text: string) =>
    historyFor(key).blame(sha, text),
  );
  ipcMain.handle("git", async (_, cmd: string, value: string) => {
    if (cmd === "stage" && !current().library.files.includes(value))
      throw Error(ui("Scegli un documento salvato"));
    const root = cmd === "clone" ? await pick() : current().root;
    if (!root) return ui("Annullato");
    if (cmd !== "clone" && current().single) throw Error(ui("Apri una cartella"));
    if (
      !(await ask(
        "Git · " + cmd,
        root +
          "\n" +
          value +
          ui("\nProcedi solo in repository attendibili. Il commit include i file già in staging."),
      ))
    )
      return ui("Annullato");
    const output = await git(root, cmd, value);
    if (session()) await update();
    return output;
  });
  ipcMain.handle(
    "change",
    async (_, id: string, next: string, action: string) => {
      const s = current();
      if (s.single) throw Error(ui("Apri una cartella"));
      let changes: Change[] = [];
      let info = "";
      if (action === "undo") changes = undo;
      else {
        const { texts, entries } = await collect(s);
        if (texts.size !== s.library.files.length || !texts.has(id))
          throw Error(ui("Aggiorna l’indice e verifica i documenti non leggibili"));
        const before = texts.get(id)!;
        info =
          ui("Riferimenti entranti: ") +
          entries
            .filter((e) => e.links.includes(id))
            .map((e) => e.id)
            .join(", ");
        if (action === "move") {
          next = next.replaceAll("\\", "/");
          if (
            !/^[^:*?"<>|]+\.m(?:d|arkdown)$/i.test(next) ||
            next
              .split("/")
              .some((v) => !v || v.startsWith(".") || v === "node_modules") ||
            !within(s.root, resolve(s.root, next))
          )
            throw Error(ui("Percorso relativo non valido"));
          for (const [doc, raw] of texts) {
            const after = rewrite(doc, raw, s.library.files, id, next);
            if (doc === id) changes.unshift({ id: next, before: null, after });
            else if (after !== raw)
              changes.push({ id: doc, before: raw, after });
          }
        } else if (action !== "delete") throw Error(ui("Azione non valida"));
        changes.push({ id, before, after: null });
      }
      if (!changes.length) throw Error(ui("Nessuna operazione da ripristinare"));
      const title =
        action === "undo"
          ? ui("Ripristinare i documenti?")
          : action === "move"
            ? ui("Spostare e aggiornare i collegamenti?")
            : ui("Eliminare ") +
              id +
              ui("? Ripristino disponibile solo fino alla prossima operazione o chiusura del repository.");
      if (
        !(await ask(title, info + "\n" + changes.map((c) => c.id).join("\n")))
      )
        return false;
      const inverse = await apply(s.root, changes);
      undo = action === "undo" ? [] : inverse;
      await update();
      return true;
    },
  );
  return activate;
}
