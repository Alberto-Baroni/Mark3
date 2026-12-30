import { ui } from "./locale";
import { app, safeStorage } from "electron";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Settings } from "./llm";

function location(s: Settings) {
  const scope = JSON.stringify([s.service ?? "ai", s.profile, s.base]);
  const directory = join(app.getPath("userData"), "api-keys");
  const file = join(directory, createHash("sha256").update(scope).digest("hex"));
  return { scope, directory, file };
}

async function checkEncryption() {
  if (!(await safeStorage.isAsyncEncryptionAvailable()) ||
      (process.platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text"))
    throw Error(ui("Cifratura non disponibile."));
}

export async function manageKey(s: Settings, action: "status" | "save" | "remove") {
  const { scope, directory, file } = location(s);
  if (action === "remove") {
    await rm(file, { force: true });
    return false;
  }
  if (action === "status") {
    try {
      return (await stat(file)).isFile();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw e;
    }
  }
  if (!s.key) throw Error(ui("Chiave mancante."));
  await checkEncryption();
  const encrypted = await safeStorage.encryptStringAsync(JSON.stringify({ scope, key: s.key }));
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = join(directory, randomUUID());
  try {
    await writeFile(temporary, encrypted, { flag: "wx", mode: 0o600 });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
  return true;
}

export async function withKey(s: Settings): Promise<Settings> {
  if (s.key) return s;
  const { scope, file } = location(s);
  try {
    const encrypted = await readFile(file);
    await checkEncryption();
    const { result } = await safeStorage.decryptStringAsync(encrypted);
    const saved = JSON.parse(result);
    if (saved.scope !== scope || typeof saved.key !== "string" || !saved.key)
      throw Error();
    return { ...s, key: saved.key };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return s;
    throw Error(ui("Chiave API illeggibile. Salvala di nuovo nelle impostazioni."));
  }
}
