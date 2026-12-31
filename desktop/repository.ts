import { ui } from "./locale";
import * as fs from "node:fs/promises";
import * as path from "node:path";

const markdown = /\.(md|markdown)$/i;
export type Library = { name: string; files: string[]; initial?: string };

export function excludedName(name: string) {
  return /^(\.git|node_modules)$/i.test(name);
}

export async function scan(root: string, single?: string): Promise<Library> {
  const files: string[] = [];
  async function visit(dir: string) {
    const entries = await fs.readdir(path.join(root, dir), {
      withFileTypes: true,
    });
    for (const entry of entries) {
      if (entry.isSymbolicLink() || excludedName(entry.name)) continue;
      const id = dir ? dir + "/" + entry.name : entry.name;
      if (entry.isDirectory()) await visit(id);
      else if (entry.isFile() && markdown.test(id)) files.push(id);
    }
  }
  if (single) {
    if (!markdown.test(single) || single !== path.basename(single))
      throw Error(ui("Formato non valido"));
    files.push(single);
  } else await visit("");
  files.sort((a, b) => a.localeCompare(b, "it", { numeric: true }));
  return {
    name: single ? ui("File singolo") : path.basename(root) || root,
    files,
    initial: files.find((f) => /^readme\.(md|markdown)$/i.test(f)) ?? files[0],
  };
}

export async function read(root: string, library: Library, id: string) {
  if (!library.files.includes(id)) throw Error(ui("Documento non disponibile"));
  const file = await fs.realpath(path.join(root, id));
  const relative = path.relative(root, file);
  if (
    path.isAbsolute(relative) ||
    relative.split(path.sep)[0] === ".." ||
    !markdown.test(file)
  )
    throw Error(ui("Percorso esterno"));
  const stat = await fs.stat(file);
  if (!stat.isFile() || stat.size > 10 * 1024 * 1024)
    throw Error(ui("File non valido o oltre 10 MiB"));
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    await fs.readFile(file),
  );
}
