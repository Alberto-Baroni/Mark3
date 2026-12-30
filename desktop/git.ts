import { ui } from "./locale";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { relative } from "node:path";
const exec = promisify(execFile);
export async function git(root: string, command: string, value: string) {
  const actions: Record<string, string[]> = {
    stage: ["--literal-pathspecs", "add", "--", value],
    status: ["status", "--short", "--branch"],
    history: ["log", "-40", "--oneline", "--decorate"],
    diff: ["diff", "--no-ext-diff", "--no-textconv", "HEAD", "--"],
    branches: ["branch", "-avv"],
    commit: ["commit", "-m", value],
    branch: ["switch", "-c", value],
    switch: ["switch", value],
    push: ["push"],
    pull: ["pull", "--ff-only"],
    clone: ["clone", "--", value, "."],
  };
  if (!Object.hasOwn(actions, command)) throw Error(ui("Comando non valido"));
  if (
    ["branch", "switch", "commit"].includes(command) &&
    (!value.trim() || value.startsWith("-"))
  )
    throw Error(ui("Argomento non valido"));
  if (command === "clone" && !/^https:\/\/[^@\s]+$/i.test(value))
    throw Error(ui("Usa un URL HTTPS"));
  async function call(args: string[]) {
    const r = await exec("git", ["--no-pager", ...args], {
      cwd: root,
      windowsHide: true,
      timeout: 90000,
      maxBuffer: 4 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
    return (r.stdout + r.stderr).trim();
  }
  if (
    command !== "clone" &&
    relative(root, await call(["rev-parse", "--show-toplevel"]))
  )
    throw Error(ui("Apri la radice del progetto Git"));
  return (await call(actions[command])) || ui("Operazione completata");
}
