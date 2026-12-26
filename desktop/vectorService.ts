import { app, BrowserWindow, ipcMain } from "electron";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { Session } from "./catalog";
import { config, embed } from "./llm";
import { digest, VectorIndex, type Hit } from "./vectors";
const schema = z.object({
  action: z.enum(["status", "index", "search", "clear"]),
  settings: config,
  id: z.string().min(1).optional(),
  question: z.string().trim().max(4000).optional(),
});
export type VectorRequest = z.infer<typeof schema>;
export type VectorReply =
  | {
      files: number;
      chunks: number;
      dimensions: number;
      updated?: number;
      failed?: number;
      stale?: number;
      hits?: Hit[];
    }
  | { error: string };
export function setupVectors(
  win: BrowserWindow,
  session: () => Session | undefined,
) {
  let job: AbortController | undefined;
  const cancel = () => job?.abort();
  win.on("closed", cancel);
  win.webContents.on("did-start-loading", cancel);
  ipcMain.on("vector-cancel", cancel);
  ipcMain.handle("vectors", async (_, input: unknown): Promise<VectorReply> => {
    const s = session();
    if (!s) return { error: "Apri un repository." };
    if (job) return { error: "Operazione in corso." };
    const parsed = schema.safeParse(input);
    if (!parsed.success)
      return { error: "Verifica le impostazioni del modello." };
    const { action, settings, id, question } = parsed.data;
    if (!settings.model) return { error: "Indica un modello di embedding." };
    if (action === "search" && !question)
      return { error: "Scrivi una domanda." };
    const scope = digest(
      JSON.stringify([
        1,
        s.root,
        s.single ? s.library.files[0] : null,
        settings.profile,
        settings.base.replace(/\/+$/, ""),
        settings.model,
      ]),
    );
    const controller = (job = new AbortController());
    let db: DatabaseSync | undefined;
    try {
      db = new DatabaseSync(join(app.getPath("userData"), "vectors.sqlite"));
      const index = new VectorIndex(db, scope);
      if (action === "clear") index.remove();
      if (action === "status" || action === "clear") return index.status();
      return await index.run(
        s,
        action,
        async (inputs) => {
          const timer = setTimeout(() => controller.abort("timeout"), 180000);
          try {
            return await embed(settings, inputs, controller.signal);
          } finally {
            clearTimeout(timer);
          }
        },
        controller.signal,
        (msg) => {
          if (!win.isDestroyed()) win.webContents.send("vector-progress", msg);
        },
        action === "index" ? id : undefined,
        question,
      );
    } catch (e) {
      if (controller.signal.aborted)
        return {
          error:
            controller.signal.reason === "timeout"
              ? "Il modello non ha risposto entro 3 minuti."
              : "Operazione interrotta. I documenti completati restano indicizzati.",
        };
      return {
        error:
          e instanceof Error ? e.message : "Errore nell’indice vettoriale.",
      };
    } finally {
      db?.close();
      job = undefined;
    }
  });
  return cancel;
}
