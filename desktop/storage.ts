import { ui } from "./locale";
import * as fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";

export function normalize(raw: string) {
  return raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}
export function encode(text: string, original: string) {
  if (normalize(original) === text) return original;
  const eol = original.match(/\r\n|\r|\n/)?.[0] ?? "\n";
  return (
    (original.startsWith("\uFEFF") ? "\uFEFF" : "") + text.replace(/\n/g, eol)
  );
}

export async function inspect(file: string) {
  try {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.size > 10 * 1024 * 1024)
      throw Error(ui("Destinazione non valida o oltre 10 MiB"));
    return await fs.readFile(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

// undefined is reserved for private recovery files.
export async function replace(
  file: string,
  data: string,
  expected?: Buffer | null,
) {
  const temp = join(dirname(file), ".mark3-" + randomUUID() + ".tmp");
  const handle = await fs.open(temp, "wx", 0o600);
  try {
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (expected !== undefined) {
      const disk = await inspect(file);
      if (expected === null ? disk !== null : !disk?.equals(expected))
        throw Error(
          ui("File modificato o rimosso sul disco. Usa Salva con nome per conservare la tua versione."),
        );
    }
    if (expected === null) {
      await fs.link(temp, file);
    } else await fs.rename(temp, file);
  } finally {
    await fs.rm(temp, { force: true });
  }
}

export class Drafts {
  private queue = Promise.resolve();
  constructor(private dir: string) {}
  update(key: string, draft?: { name: string; text: string }) {
    if (!/^[a-f0-9-]{36}$/.test(key)) throw Error(ui("Identificatore non valido"));
    const file = join(this.dir, key + ".json");
    const task = this.queue.then(async () => {
      await fs.mkdir(this.dir, { recursive: true });
      if (draft) await replace(file, JSON.stringify(draft));
      else await fs.rm(file, { force: true });
    });
    this.queue = task.catch(() => {});
    return task;
  }
  async list() {
    await fs.mkdir(this.dir, { recursive: true });
    const drafts = [];
    for (const file of await fs.readdir(this.dir)) {
      if (!/^[a-f0-9-]{36}\.json$/.test(file)) continue;
      const { name, text } = JSON.parse(
        await fs.readFile(join(this.dir, file), "utf8"),
      );
      if (typeof name === "string" && typeof text === "string")
        drafts.push({ key: file.slice(0, -5), name, text });
    }
    return drafts;
  }
}
