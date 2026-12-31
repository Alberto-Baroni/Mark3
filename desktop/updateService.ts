import { ui } from "./locale";
import { app, BrowserWindow, dialog, ipcMain, session } from "electron";
import { readFile, writeFile, access, mkdir, rename, rm } from "node:fs/promises";
import { join, isAbsolute, dirname } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { check, download, newer, source, verifyFile, type Release } from "./updates";

export type UpdateState = {
  current: string; folder: string; automatic: boolean; installed: boolean;
  status: "idle" | "checking" | "current" | "available" | "downloading" | "ready" | "installing";
  release?: Release; percent?: number; error?: string;
};
export type UpdateAction = "status" | "folder" | "github" | "toggle" | "check" | "download" | "install";

export function updateRequest(): typeof fetch {
  const updates = session.fromPartition("mark3-updates");
  // Electron can leave Response.url empty. Enforce HTTPS on every redirect too.
  updates.webRequest.onBeforeRequest(({ url }, done) => {
    done({ cancel: !url.startsWith("https://") });
  });
  return (url, init) => updates.fetch(String(url), init);
}

export async function setupUpdates(win: BrowserWindow) {
  const profile = app.getPath("userData");
  const config = join(profile, "updates.json");
  const cache = join(profile, "updates");
  const file = join(cache, "Mark3-Update.exe");
  const state: UpdateState = {
    current: app.getVersion(), folder: "", automatic: false, installed: false, status: "idle",
  };
  if (process.platform === "linux") {
    // The signed update manifest describes an NSIS installer only.
    ipcMain.handle("updates", () => state);
    return;
  }
  if (app.isPackaged && process.platform === "win32") {
    state.installed = await access(join(dirname(process.execPath), "Uninstall Mark3.exe"))
      .then(() => true, () => false);
  }
  try {
    const saved = JSON.parse(await readFile(config, "utf8"));
    if (typeof saved.folder === "string" && (!saved.folder || isAbsolute(saved.folder))) {
      state.folder = saved.folder;
      state.automatic = saved.automatic === true;
    }
  } catch { /* First start stays offline. */ }

  let busy = false;
  function send() {
    if (!win.isDestroyed()) win.webContents.send("update-state", state);
  }
  const request = updateRequest();
  const read = () => source(state.folder, request);
  async function run(action: UpdateAction) {
    if (busy || action === "status") return state;
    busy = true;
    state.error = undefined;
    try {
      if (action === "folder" || action === "github" || action === "toggle") {
        let folder = state.folder;
        if (action === "folder") {
          const result = await dialog.showOpenDialog(win, {
            title: ui("Cartella aggiornamenti Mark3"), properties: ["openDirectory"],
            defaultPath: process.env.OneDriveCommercial || process.env.OneDrive,
          });
          if (result.canceled) return state;
          folder = result.filePaths[0];
        } else if (action === "github") folder = "";
        const automatic = action === "toggle" ? !state.automatic : state.automatic;
        await writeFile(config + ".tmp", JSON.stringify({ folder, automatic }));
        await rename(config + ".tmp", config);
        if (folder !== state.folder) {
          state.status = "idle";
          state.release = undefined;
        }
        Object.assign(state, { folder, automatic });
      } else if (action === "check") {
        state.status = "checking";
        state.release = undefined;
        send();
        const signal = AbortSignal.timeout(20000);
        const info = await Promise.race([
          check(read(), signal),
          once(signal, "abort").then(() => { throw Error(ui("Tempo di attesa scaduto.")); }),
        ]);
        if (newer(info.version, state.current)) {
          state.release = info;
          state.status = "available";
        } else state.status = "current";
      } else if (action === "download" && state.release && state.status === "available") {
        state.status = "downloading";
        state.percent = 0;
        send();
        await mkdir(cache, { recursive: true });
        await rm(file + ".part", { force: true });
        await download(read(), state.release, file + ".part", AbortSignal.timeout(900000),
          percent => { state.percent = percent; send(); });
        await rename(file + ".part", file);
        state.status = "ready";
      } else if (action === "install" && state.installed && state.status === "ready" && state.release) {
        state.status = "installing";
        send();
        await verifyFile(file, state.release);
        const child = spawn(file, ["/S", "--updated", "--force-run"], {
          detached: true, stdio: "ignore", windowsHide: true,
        });
        await once(child, "spawn");
        child.unref();
        win.destroy();
      }
    } catch (e) {
      state.status = state.release ? "available" : "idle";
      const missing = (e as NodeJS.ErrnoException)?.code === "ENOENT";
      if (state.folder && missing && (action === "check" || action === "download"))
        state.error = (action === "check" ? ui("File mark3-update.json assente. ") : ui("Installer assente. ")) +
          ui("Controlla la cartella e attendi la sincronizzazione.");
      else if (!state.folder && e instanceof TypeError)
        state.error = ui("GitHub non raggiungibile. Controlla la connessione e riprova.");
      else state.error = e instanceof Error ? e.message : ui("Operazione non riuscita.");
    } finally {
      busy = false;
      send();
    }
    return state;
  }
  ipcMain.handle("updates", (event, action: UpdateAction) => {
    if (event.senderFrame !== win.webContents.mainFrame) throw Error(ui("Richiesta non valida."));
    return run(action);
  });
  if (state.automatic) win.webContents.once("did-finish-load", () => void run("check"));
}
