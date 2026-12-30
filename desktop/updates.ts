import { ui } from "./locale";
import { createHash, verify } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, rm } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

export const publicKey = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAvNywbK5u3VydnZpjGoTCKEe0mYWCe9f3uo/QfEQLBdk=
-----END PUBLIC KEY-----`;
export const manifest = "mark3-update.json";
export const github = "https://github.com/Alberto-Baroni/Mark3/releases/latest/download/";
export type Release = { version: string; size: number; sha512: string; notes: string };
export function filename(version: string) {
  return "Mark3-Setup-" + version + ".exe";
}

export function newer(version: string, current: string) {
  const parts = (s: string) => {
    if (typeof s !== "string" || !/^(0|[1-9]\d{0,7})(\.(0|[1-9]\d{0,7})){2}$/.test(s))
      throw Error(ui("Versione non valida."));
    return s.split(".").map(Number);
  };
  const a = parts(version), b = parts(current);
  return (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) > 0;
}

export function authenticate(text: string, key = publicKey): Release {
  const { payload, signature } = JSON.parse(text);
  if (typeof payload !== "string" || typeof signature !== "string" ||
      !verify(null, Buffer.from(payload), key, Buffer.from(signature, "base64")))
    throw Error(ui("Firma del rilascio non valida."));
  const data = JSON.parse(payload);
  if (data.app !== "it.mark3.desktop/win-x64" || !newer(data.version, "0.0.0") ||
      !Number.isSafeInteger(data.size) || data.size <= 0 || data.size > 1024 ** 3 ||
      typeof data.notes !== "string" || !/^[a-f0-9]{128}$/.test(data.sha512))
    throw Error(ui("Dati del rilascio non validi."));
  return data;
}

export type Source = (name: string, signal: AbortSignal) => Promise<AsyncIterable<Uint8Array>>;
export function source(folder: string, request: typeof fetch): Source {
  return async (name, signal) => {
    if (folder) return createReadStream(join(folder, name), { signal });
    const res = await request(github + name, { signal, credentials: "omit", cache: "no-store" });
    if (!res.ok)
      throw Error(ui("GitHub Releases non disponibile (HTTP ") + res.status + ui("). Verifica che il rilascio sia pubblico."));
    if (res.url && !res.url.startsWith("https://"))
      throw Error(ui("Aggiornamento bloccato. È richiesta una connessione HTTPS."));
    if (!res.body) throw Error(ui("Risposta di GitHub Releases senza contenuto."));
    return res.body as unknown as AsyncIterable<Uint8Array>;
  };
}

export async function check(read: Source, signal: AbortSignal) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of await read(manifest, signal)) {
    if ((size += chunk.length) > 65536) throw Error(ui("File di aggiornamento troppo grande."));
    chunks.push(Buffer.from(chunk));
  }
  return authenticate(Buffer.concat(chunks).toString("utf8"));
}

export async function download(read: Source, release: Release, destination: string,
  signal: AbortSignal, progress: (percent: number) => void) {
  const hash = createHash("sha512");
  let size = 0, last = -1;
  async function* measured() {
    const input = await read(filename(release.version), signal);
    for await (const chunk of input) {
      size += chunk.length;
      if (size > release.size) throw Error(ui("Dimensione installer non valida."));
      hash.update(chunk);
      const percent = Math.floor(size * 100 / release.size);
      if (percent !== last) progress(last = percent);
      yield chunk;
    }
  }
  const output = await open(destination, "wx");
  try {
    await pipeline(measured(), output.createWriteStream(), { signal });
    if (size !== release.size || hash.digest("hex") !== release.sha512)
      throw Error(ui("Installer incompleto o modificato. Attendi la sincronizzazione e riprova."));
  } catch (e) {
    await output.close();
    await rm(destination, { force: true });
    throw e;
  }
}

export async function verifyFile(file: string, release: Release) {
  const hash = createHash("sha512");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  if (hash.digest("hex") !== release.sha512) throw Error(ui("Installer modificato. Scaricalo di nuovo."));
}
