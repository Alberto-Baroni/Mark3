import { ui } from "./locale";
import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, relative } from "node:path";

export class Recents {
  private lists = { files: [] as string[], repositories: [] as string[] };

  constructor(private location: string) {
    try {
      const saved = JSON.parse(readFileSync(location, "utf8"));
      for (const key of ["files", "repositories"] as const)
        if (Array.isArray(saved?.[key]))
          this.lists[key] = saved[key]
            .filter((p: unknown) => typeof p === "string" && isAbsolute(p))
            .slice(0, 10);
    } catch {
      // First start or invalid history.
    }
  }

  list(single: boolean) {
    return single ? this.lists.files : this.lists.repositories;
  }

  update(single: boolean, path: string, remove = false) {
    const list = this.list(single);
    const index = list.findIndex((p) => relative(p, path) === "");
    if (remove && index < 0) return;
    if (index >= 0) list.splice(index, 1);
    if (!remove) list.unshift(path);
    list.splice(10);
    try {
      writeFileSync(this.location, JSON.stringify(this.lists), { mode: 0o600 });
    } catch (error) {
      console.warn(ui("Impossibile salvare i recenti"), error);
    }
  }
}
