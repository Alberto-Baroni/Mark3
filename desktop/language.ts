import { ui } from "./locale";
import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { readFile, writeFile } from "node:fs/promises";
import { basename, join, isAbsolute } from "node:path";
import { execFile, ChildProcess } from "node:child_process";
import { Worker } from "node:worker_threads";

const dictionaries = new Map(
  Object.entries({
    "it-IT": "it",
    "en-US": "en",
    "en-GB": "en-gb",
    "de-DE": "de",
    "fr-FR": "fr",
    "es-ES": "es",
  }),
);
export type Match = {
  offset: number;
  length: number;
  message: string;
  replacements: { value: string }[];
  rule: { issueType: string };
};
export function language(
  win: BrowserWindow,
  session: () => { root: string; single: boolean } | undefined,
) {
  let worker: Worker | undefined,
    current = "",
    counter = 0,
    child: ChildProcess | undefined;
  const pending = new Map<
    number,
    { resolve: (words: string[]) => void; reject: (err: Error) => void }
  >();
  function stop(reason: Error) {
    void worker?.terminate();
    worker = undefined;
    for (const p of pending.values()) p.reject(reason);
    pending.clear();
  }
  win.on("closed", () => {
    stop(Error(ui("Chiusura")));
    child?.kill();
  });
  ipcMain.handle("proof-scope", () => session()?.root || "");
  ipcMain.handle(
    "spell",
    (_, languages: string[], words: string[], suggest: string) => {
      if (
        !Array.isArray(languages) ||
        !languages.length ||
        languages.length > dictionaries.size ||
        new Set(languages).size !== languages.length ||
        !languages.every((lang) => dictionaries.has(lang)) ||
        !Array.isArray(words) ||
        typeof suggest !== "string" ||
        suggest.length > 80 ||
        words.some((w) => typeof w !== "string" || w.length > 80)
      )
        throw Error(ui("Parametri Hunspell non validi"));
      const key = languages.join(",");
      if (!worker || current !== key) {
        stop(Error(ui("Lingua cambiata")));
        current = key;
        const base = app.isPackaged
          ? process.resourcesPath
          : join(__dirname, "renderer");
        const w = (worker = new Worker(
          app.isPackaged
            ? join(process.resourcesPath, "spell.cjs")
            : join(__dirname, "hunspell.js"),
          {
            workerData: languages.map((lang) =>
              join(base, "dict", dictionaries.get(lang)!),
            ),
          },
        ));
        w.on("error", (err) => {
          if (worker === w) stop(err);
        });
        w.on("exit", () => {
          if (worker === w) stop(Error(ui("Hunspell terminato")));
        });
        w.on("message", ({ id, result, error }) => {
          const job = pending.get(id);
          pending.delete(id);
          if (error) job?.reject(Error(error));
          else job?.resolve(result);
        });
      }
      return new Promise<string[]>((resolve, reject) => {
        const id = ++counter;
        pending.set(id, { resolve, reject });
        worker!.postMessage({ id, words, suggest });
      });
    },
  );
  const config = join(app.getPath("userData"), "languagetool.txt");
  const configured = () => readFile(config, "utf8").catch(() => "");
  ipcMain.handle("grammar-config", async (_, action: string) => {
    if (action === "select") {
      const choice = await dialog.showOpenDialog(win, {
        title:
          ui("Seleziona languagetool-commandline.jar da una distribuzione attendibile"),
        properties: ["openFile"],
        filters: [{ name: "LanguageTool", extensions: ["jar"] }],
      });
      if (!choice.canceled) {
        const file = choice.filePaths[0];
        if (
          basename(file) !== "languagetool-commandline.jar" ||
          !isAbsolute(file) ||
          file.startsWith("\\\\")
        )
          throw Error(ui("Seleziona languagetool-commandline.jar su disco locale"));
        await writeFile(config, file);
      }
    } else if (action === "disable") {
      child?.kill();
      await writeFile(config, "");
    }
    return !!(await configured());
  });
  ipcMain.handle("grammar", async (_, lang: string, text: string) => {
    const jar = await configured();
    if (!jar || !dictionaries.has(lang) || typeof text !== "string")
      throw Error(ui("Configura LanguageTool"));
    if (text.length > 200000)
      throw Error(
        ui("LanguageTool supporta fino a 200.000 caratteri per verifica"),
      );
    if (child) throw Error(ui("Verifica già in corso"));
    return new Promise<Match[]>((resolve, reject) => {
      child = execFile(
        "java",
        [
          "-Dfile.encoding=UTF-8",
          "-Djava.awt.headless=true",
          "-jar",
          jar,
          "--json",
          "-c",
          "utf-8",
          "-l",
          lang === "it-IT" ? "it" : lang,
          "-",
        ],
        { windowsHide: true, timeout: 90000, maxBuffer: 16000000 },
        (error, out, err) => {
          child = undefined;
          if (error)
            return reject(
              Error(
                ui("Verifica Java e LanguageTool. ") +
                  (err || error.message).slice(-300),
              ),
            );
          try {
            resolve(JSON.parse(out).matches);
          } catch {
            reject(Error(ui("Risposta LanguageTool non valida")));
          }
        },
      );
      child.stdin!.on("error", () => {}).end(text, "utf8");
    });
  });
}
