import { contextBridge, ipcRenderer } from "electron";
import type { Library } from "./repository";
import type { Entry, Publication } from "./links";
import type { Page } from "./publish";
import type { Revision, Attribution } from "./fileHistory";
const api = {
  fileHistory: (
    key: string,
  ): Promise<{ path: string; revisions: Revision[] }> =>
    ipcRenderer.invoke("file-history", key),
  fileVersion: (key: string, sha: string): Promise<string> =>
    ipcRenderer.invoke("file-version", key, sha),
  fileBlame: (key: string, sha: string, text: string): Promise<Attribution[]> =>
    ipcRenderer.invoke("file-blame", key, sha, text),
  index: (cb: (list: Entry[]) => void, error: (msg: string) => void) => {
    const receive = (_: unknown, list: Entry[]) => cb(list),
      fail = (_: unknown, msg: string) => error(msg);
    ipcRenderer.on("index", receive);
    ipcRenderer.on("index-error", fail);
    return () => {
      ipcRenderer.off("index", receive);
      ipcRenderer.off("index-error", fail);
    };
  },
  refresh: (): Promise<void> => ipcRenderer.invoke("refresh"),
  source: (id: string): Promise<string> => ipcRenderer.invoke("source", id),
  search: (q: string): Promise<string[]> => ipcRenderer.invoke("search", q),
  change: (id: string, next: string, action: string): Promise<boolean> =>
    ipcRenderer.invoke("change", id, next, action),
  git: (cmd: string, value: string): Promise<string> =>
    ipcRenderer.invoke("git", cmd, value),
  css: (): Promise<string | undefined> => ipcRenderer.invoke("css"),
  pasteImage: (key: string, data: ArrayBuffer): Promise<string | undefined> =>
    ipcRenderer.invoke("paste-image", key, data),
  insert: (key: string): Promise<string | undefined> =>
    ipcRenderer.invoke("insert", key),
  image: (id: string, path: string, key: string): Promise<string> =>
    ipcRenderer.invoke("image", id, path, key),
  graphic: (format: string, data: string): Promise<void> =>
    ipcRenderer.invoke("graphic", format, data),
  publish: (options: Publication, pages: Page[]): Promise<string | undefined> =>
    ipcRenderer.invoke("publish", options, pages),
  choose: (single: boolean): Promise<Library | undefined> =>
    ipcRenderer.invoke("choose", single),
  activate: (): Promise<void> => ipcRenderer.invoke("activate"),
  read: (id: string, key: string): Promise<string> =>
    ipcRenderer.invoke("read", id, key),
  save: (
    key: string,
    name: string,
    text: string,
    as: boolean,
  ): Promise<{ id?: string; name: string } | undefined> =>
    ipcRenderer.invoke("save", key, name, text, as),
  confirm: (name: string): Promise<number> =>
    ipcRenderer.invoke("confirm", name),
  recover: (): Promise<{ key: string; name: string; text: string }[]> =>
    ipcRenderer.invoke("recover"),
  draft: (key: string, data?: { name: string; text: string }): Promise<void> =>
    ipcRenderer.invoke("draft", key, data),
  forget: (key: string): Promise<void> => ipcRenderer.invoke("forget", key),
  closing: (cb: () => void) => {
    ipcRenderer.on("closing", cb);
    return () => {
      ipcRenderer.removeListener("closing", cb);
    };
  },
  exit: () => ipcRenderer.send("exit"),
};
contextBridge.exposeInMainWorld("mark3", api);
export type Api = typeof api;
