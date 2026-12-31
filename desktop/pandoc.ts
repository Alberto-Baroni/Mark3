import { accessSync, constants, statSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";

export function findPandoc(root: string, packaged: boolean, env = process.env) {
  const folders = [join(root, "pandoc")];
  if (!packaged) folders.push(join(root, "tools", "pandoc-3.15"));
  const windows = process.platform === "win32";
  if (windows) for (const dir of [env.LOCALAPPDATA, env.ProgramFiles, env["ProgramFiles(x86)"]]) {
    if (dir && isAbsolute(dir)) folders.push(join(dir, "Pandoc"));
  }
  // Never resolve an executable against the open document's working directory.
  for (const entry of (env.PATH ?? "").split(delimiter)) {
    const dir = entry.trim().replace(/^"|"$/g, "");
    if (isAbsolute(dir)) folders.push(dir);
  }
  for (const dir of folders) {
    const candidate = join(dir, windows ? "pandoc.exe" : "pandoc");
    try {
      if (!windows) accessSync(candidate, constants.X_OK);
      if (statSync(candidate, { throwIfNoEntry: false })?.isFile()) return candidate;
    } catch {
      // An inaccessible PATH entry must not hide a later installation.
    }
  }
}
