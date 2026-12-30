import { ui, language } from "./locale";
import { app, BrowserWindow, ipcMain } from "electron";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import type { Operation, Report } from "./maintenance";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { Session } from "./catalog";
import { config, embed } from "./llm";
import { withKey } from "./apiKeys";
import { digest, VectorIndex, type Hit, type IndexLabel } from "./vectors";
const schema = z.object({
  action: z.enum(["status", "index", "search", "clear"]),
  settings: config,
  id: z.string().min(1).optional(),
  question: z.string().trim().max(4000).optional(),
});
export type VectorRequest = z.infer<typeof schema>;
const maintenance = z.object({
  settings: config.pick({ profile: true, model: true, base: true }).optional(),
  operation: z.union([
    z.object({ action: z.enum(["status", "compact", "clean", "list"]) }),
    z.object({ action: z.literal("delete"), scope: z.string().regex(/^[a-f0-9]{64}$/) }),
    z.object({ action: z.literal("save"), policy: z.object({
      enabled: z.boolean(), days: z.number().int().min(1).max(3650),
      mb: z.number().int().min(1).max(100000),
    }) }),
  ]),
});
export type MaintenanceRequest = z.infer<typeof maintenance>;
function scopeFor(s: Session, settings: Pick<VectorRequest["settings"], "profile" | "base" | "model">) {
  return digest(JSON.stringify([1, s.root, s.single ? s.library.files[0] : null,
    settings.profile, settings.base.replace(/\/+$/, ""), settings.model]));
}
function labelFor(s: Session, settings: Pick<VectorRequest["settings"], "profile" | "model">) {
  return {
    repository: s.single ? join(s.root, s.library.files[0]) : s.root,
    profile: settings.profile,
    model: settings.model,
  };
}
function runMaintenance(path: string, active: string, operation: Operation, label?: IndexLabel) {
  return new Promise<Report>((resolve, reject) => {
    const worker = new Worker(app.isPackaged
      ? join(process.resourcesPath, "maintenance.cjs")
      : join(__dirname, "maintenance.js"), { workerData: { path, active, operation, label, language } });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => reject(Error(ui("Manutenzione interrotta."))));
  });
}
export type VectorReply =
  | {
      files: number;
      chunks: number;
      dimensions: number;
      updated?: number;
      failed?: number;
      stale?: number;
      hits?: Hit[];
      warning?: string;
    }
  | { error: string };
export function setupVectors(
  win: BrowserWindow,
  session: () => Session | undefined,
) {
  let job: AbortController | undefined;
  const path = join(app.getPath("userData"), "vectors.sqlite");
  ipcMain.handle("maintenance", async (_, input: unknown) => {
    if (job) throw Error(ui("Operazione in corso."));
    const { settings, operation } = maintenance.parse(input);
    const s = session();
    const active = s && settings?.model ? scopeFor(s, settings) : "";
    job = new AbortController();
    try {
      return await runMaintenance(path, active, operation,
        s && settings?.model ? labelFor(s, settings) : undefined);
    } finally {
      job = undefined;
    }
  });
  const cancel = () => job?.abort();
  win.on("closed", cancel);
  win.webContents.on("did-start-loading", cancel);
  ipcMain.on("vector-cancel", cancel);
  ipcMain.handle("vectors", async (_, input: unknown): Promise<VectorReply> => {
    const s = session();
    if (!s) return { error: ui("Apri un repository.") };
    if (job) return { error: ui("Operazione in corso.") };
    const parsed = schema.safeParse(input);
    if (!parsed.success)
      return { error: ui("Verifica le impostazioni del modello.") };
    const { action, settings, id, question } = parsed.data;
    if (!settings.model) return { error: ui("Indica un modello di embedding.") };
    if (action === "search" && !question)
      return { error: ui("Scrivi una domanda.") };
    const scope = scopeFor(s, settings);
    const controller = (job = new AbortController());
    let db: DatabaseSync | undefined;
    try {
      db = new DatabaseSync(path);
      const index = new VectorIndex(db, scope, labelFor(s, settings));
      if (action === "clear") index.remove();
      if (action === "status") return index.status();
      const credentials = action === "clear" ? settings : await withKey({ ...settings, service: "vectors" });
      const result = action === "clear" ? index.status() : await index.run(
        s,
        action,
        async (inputs) => {
          const timer = setTimeout(() => controller.abort("timeout"), 180000);
          try {
            return await embed(credentials, inputs, controller.signal);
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
      db.close();
      db = undefined;
      try {
        const report = await runMaintenance(path, scope, { action: "auto" });
        const warning = [
          report.warning,
          report.over ? ui("Database oltre il limite di ") + report.policy.mb + " MB." : "",
        ].filter(Boolean).join(" ");
        return { ...result, warning };
      } catch (error) {
        return { ...result, warning: ui("Manutenzione incompleta. ") + String(error) };
      }
    } catch (e) {
      if (controller.signal.aborted)
        return {
          error:
            controller.signal.reason === "timeout"
              ? ui("Il modello non ha risposto entro 3 minuti.")
              : ui("Operazione interrotta. I documenti completati restano indicizzati."),
        };
      return {
        error:
          e instanceof Error ? e.message : ui("Errore nell’indice vettoriale."),
      };
    } finally {
      db?.close();
      job = undefined;
    }
  });
  return cancel;
}
