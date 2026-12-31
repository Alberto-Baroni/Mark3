import { ui } from "./locale";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { relative } from "node:path";
const exec = promisify(execFile);

async function gitPaths(root: string, args: string[], input?: string[]) {
  if (input?.length === 0) return [];
  const check = exec("git", args, {
    cwd: root,
    windowsHide: true,
    timeout: 5000,
    maxBuffer: 8 * 1024 * 1024,
  });
  // Git can exit before reading stdin, e.g. outside a working tree.
  check.child.stdin?.on("error", () => {}).end(input ? input.join("\0") + "\0" : undefined);
  try {
    const { stdout } = await check;
    return stdout.split("\0").filter(Boolean);
  } catch {
    // No matches (exit 1) or Git unavailable. Keep all documents visible.
    return [];
  }
}

export async function treeStatus(root: string, files: string[]) {
  const dirs = new Set<string>();
  for (const file of files) {
    for (let i = file.indexOf("/"); i >= 0; i = file.indexOf("/", i + 1))
      dirs.add(file.slice(0, i + 1));
  }
  const check = ["check-ignore", "-z", "--stdin"];
  const diff = ["diff", "--relative", "--name-only", "--no-renames", "--no-ext-diff", "-z"];
  const [ignored, folders, staged, unstaged, untracked] = await Promise.all([
    gitPaths(root, check, files),
    // A folder can match an ignore rule even if it contains tracked files.
    gitPaths(root, [...check, "--no-index"], [...dirs]),
    gitPaths(root, [...diff, "--cached", "--", "."]),
    gitPaths(root, [...diff, "--", "."]),
    gitPaths(root, [
      "ls-files", "--others", "--exclude-standard", "-z", "--",
      ":(icase)*.md", ":(icase)*.markdown",
    ]),
  ]);
  return {
    ignored: new Set(ignored),
    folders,
    modified: new Set([...staged, ...unstaged]),
    untracked: new Set(untracked),
  };
}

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
