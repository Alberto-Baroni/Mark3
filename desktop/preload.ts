import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { Language, Preference } from "./locale";
import type { Library } from "./repository";
import type { Entry, Publication } from "./links";
import type { Page } from "./publish";
import type { Revision, Attribution } from "./fileHistory";
import type { McpStatus, Command } from "./mcp";
import type { Settings, Generation, LlmResult } from "./llm";
window.addEventListener("dragover", event => {
  if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
}, true);
window.addEventListener("drop", event => {
  const files = event.dataTransfer?.files;
  if (!files?.length) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.isTrusted && files.length === 1) {
    const path = webUtils.getPathForFile(files[0]);
    if (path) ipcRenderer.send("drop-file", path);
  }
}, true);

const api = {
  listenFiles: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on("file-request", listener);
    ipcRenderer.send("listen-files");
    return () => { ipcRenderer.removeListener("file-request", listener); };
  },
  takeFile: (): Promise<{ key?: string; id?: string; library?: Library } | undefined> =>
    ipcRenderer.invoke("take-file"),
  linux: process.platform === "linux",
  language: process.argv.includes("--mark3-ui=en") ? "en" as Language : "it" as Language,
  preference: (process.argv.includes("--mark3-preference=en") ? "en" :
    process.argv.includes("--mark3-preference=it") ? "it" : "system") as Preference,
  setLanguage: (value: Preference): Promise<void> => ipcRenderer.invoke("ui-language", value),
  llmKey: (settings: Settings, action: "status" | "save" | "remove"):
    Promise<{ saved?: boolean; error?: string }> => ipcRenderer.invoke("llm-key", settings, action),
  updates: (action: import("./updateService").UpdateAction): Promise<import("./updateService").UpdateState> =>
    ipcRenderer.invoke("updates", action),
  updateListener: (cb: (state: import("./updateService").UpdateState) => void) => {
    const receive = (_: unknown, state: import("./updateService").UpdateState) => cb(state);
    ipcRenderer.on("update-state", receive);
    return () => { ipcRenderer.off("update-state", receive); };
  },
  maintenance: (request: import("./vectorService").MaintenanceRequest):
    Promise<import("./maintenance").Report> => ipcRenderer.invoke("maintenance", request),
  vectors: (
    request: import("./vectorService").VectorRequest,
  ): Promise<import("./vectorService").VectorReply> =>
    ipcRenderer.invoke("vectors", request),
  stopVectors: () => ipcRenderer.send("vector-cancel"),
  vectorProgress: (show: (msg: string) => void) => {
    const receive = (_: unknown, msg: string) => show(msg);
    ipcRenderer.on("vector-progress", receive);
    return () => {
      ipcRenderer.off("vector-progress", receive);
    };
  },
  llm: (settings: Settings, generation?: Generation): Promise<LlmResult> =>
    ipcRenderer.invoke("llm", settings, generation),
  cancelLlm: () => ipcRenderer.send("llm-cancel"),
  mcpCreate: (id: string, text: string): Promise<boolean> =>
    ipcRenderer.invoke("mcp-create", id, text),
  mcpControl: (action: string, write = false): Promise<McpStatus | undefined> =>
    ipcRenderer.invoke("mcp-control", action, write),
  mcpListen: (cb: (cmd: Command) => Promise<unknown>) => {
    const receive = async (_: unknown, key: string, cmd: Command) => {
      try {
        const data = await cb(cmd);
        ipcRenderer.send("mcp-result", key, { data });
      } catch (e) {
        ipcRenderer.send("mcp-result", key, {
          error: e instanceof Error ? e.message : "Operazione MCP fallita",
        });
      }
    };
    ipcRenderer.on("mcp-action", receive);
    return () => {
      ipcRenderer.off("mcp-action", receive);
    };
  },
  proofScope: (): Promise<string> => ipcRenderer.invoke("proof-scope"),
  spell: (languages: string[], words: string[], suggest = ""): Promise<string[]> =>
    ipcRenderer.invoke("spell", languages, words, suggest),
  grammarConfig: (action = ""): Promise<boolean> =>
    ipcRenderer.invoke("grammar-config", action),
  grammar: (
    lang: string,
    text: string,
  ): Promise<import("./language").Match[]> =>
    ipcRenderer.invoke("grammar", lang, text),
  fileHistory: (
    key: string,
  ): Promise<{ path: string; revisions: Revision[] }> =>
    ipcRenderer.invoke("file-history", key),
  fileVersion: (key: string, sha: string): Promise<string> =>
    ipcRenderer.invoke("file-version", key, sha),
  fileBlame: (key: string, sha: string, text: string): Promise<Attribution[]> =>
    ipcRenderer.invoke("file-blame", key, sha, text),
  index: (cb: (list: Entry[], folders: string[]) => void, error: (msg: string) => void) => {
    const receive = (_: unknown, list: Entry[], folders: string[]) => cb(list, folders),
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
  image: (
    id: string,
    path: string,
    key: string,
  ): Promise<{ src: string } | { error: string }> =>
    ipcRenderer.invoke("image", id, path, key),
  graphic: (format: string, data: string): Promise<void> =>
    ipcRenderer.invoke("graphic", format, data),
  publish: (options: Publication, pages: Page[]): Promise<string | undefined> =>
    ipcRenderer.invoke("publish", options, pages),
  recents: (): Promise<{
    single: boolean; path: string; name: string; id?: string; key?: string;
  }[]> => ipcRenderer.invoke("recents"),
  removeRecent: (single: boolean, path: string): Promise<void> =>
    ipcRenderer.invoke("remove-recent", single, path),
  visit: (key: string) => ipcRenderer.send("visit", key),
  choose: (single: boolean, recent?: string): Promise<Library | undefined> =>
    ipcRenderer.invoke("choose", single, recent),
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
