import { ui } from "./locale";
import { execFile } from "node:child_process";
import { dirname, relative, sep } from "node:path";
import { normalize, encode } from "./storage";

export type Revision = {
  sha: string;
  author: string;
  date: string;
  subject: string;
  path: string;
};
export type Attribution = {
  sha: string;
  author: string;
  date: string;
  subject: string;
  text: string;
};

function run(cwd: string, args: string[], input?: string): Promise<string> {
  return new Promise((ok, fail) => {
    const child = execFile(
      "git",
      [
        "--no-pager",
        "--literal-pathspecs",
        "-c",
        "core.fsmonitor=false",
        ...args,
      ],
      {
        cwd,
        encoding: "utf8",
        windowsHide: true,
        maxBuffer: 32 * 1024 * 1024,
        timeout: 30000,
        env: {
          ...process.env,
          GIT_OPTIONAL_LOCKS: "0",
          GIT_TERMINAL_PROMPT: "0",
          GIT_NO_LAZY_FETCH: "1",
          LC_ALL: "C",
        },
      },
      (error, stdout, stderr) => {
        if (!error) return ok(stdout);
        if (error.code === "ENOENT")
          return fail(Error(ui("Git non trovato nel PATH.")));
        if (stderr.includes("not a git repository"))
          return fail(Error(ui("Questo file non appartiene a un repository Git.")));
        if (
          stderr.includes("does not have any commits yet") ||
          stderr.includes("bad revision")
        )
          return fail(Error(ui("Nessun commit disponibile nel repository.")));
        fail(Error(stderr.trim() || error.message));
      },
    );
    child.stdin?.on("error", (e) => {
      if ((e as NodeJS.ErrnoException).code !== "EPIPE") fail(e);
    });
    child.stdin?.end(input);
  });
}

export async function fileHistory(file: string) {
  const root = (
    await run(dirname(file), ["rev-parse", "--show-toplevel"])
  ).trimEnd();
  const path = relative(root, file).split(sep).join("/");
  const log = await run(root, [
    "log",
    "--follow",
    "--find-renames",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--no-show-signature",
    "--name-status",
    "-z",
    "--format=%x00M3:%H%x00%an%x00%aI%x00%s",
    "--",
    path,
  ]);
  const revisions: Revision[] = [];
  // With -z Git keeps path names verbatim, including spaces, tabs and accents.
  for (const record of log.split("\0M3:").slice(1)) {
    const [sha, author, date, subject, status, first, second] =
      record.split("\0");
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha) || !first) continue;
    if (status.trim() === "D") break;
    const name = /^[RC]/.test(status.trim()) ? second : first;
    if (name) revisions.push({ sha, author, date, subject, path: name });
    if (status.trim() === "A") break;
  }
  if (!revisions.length)
    throw Error(
      ui("Nessuna versione registrata per questo percorso nel ramo corrente. Verifica che il file sia stato incluso in un commit."),
    );
  function revision(sha: string) {
    const found = revisions.find((r) => r.sha === sha);
    if (!found) throw Error(ui("Revisione non disponibile per questo file"));
    return found;
  }
  return {
    path,
    revisions,
    async text(sha: string) {
      const r = revision(sha);
      return normalize(
        await run(root, ["cat-file", "blob", r.sha + ":" + r.path]),
      );
    },
    async blame(sha: string, text: string) {
      const r = sha ? revision(sha) : undefined;
      // CodeMirror uses LF internally. Preserve the committed BOM and line endings for attribution.
      const input = r
        ? undefined
        : encode(
            text,
            await run(root, [
              "cat-file",
              "blob",
              revisions[0].sha + ":" + revisions[0].path,
            ]),
          );
      const raw = await run(
        root,
        [
          "blame",
          "--no-textconv",
          "--line-porcelain",
          ...(r ? [r.sha] : ["--contents", "-"]),
          "--",
          r?.path ?? path,
        ],
        input,
      );
      const rows: Attribution[] = [];
      let row: Attribution | undefined;
      for (const line of raw.split("\n")) {
        if (/^[a-f0-9]{40,64} \d+ \d+/.test(line))
          row = {
            sha: line.split(" ")[0],
            author: "",
            date: "",
            subject: "",
            text: "",
          };
        else if (row) {
          if (line.startsWith("author ")) row.author = line.slice(7);
          if (line.startsWith("author-time "))
            row.date = new Date(Number(line.slice(12)) * 1000).toISOString();
          if (line.startsWith("summary ")) row.subject = line.slice(8);
          if (line.startsWith("\t")) {
            row.text = line.slice(1).replace(/\r$/, "");
            if (!rows.length) row.text = row.text.replace(/^\uFEFF/, "");
            if (/^0+$/.test(row.sha))
              Object.assign(row, {
                sha: "",
                author: ui("Modifica locale"),
                date: "",
                subject: ui("Riga non ancora inclusa in un commit"),
              });
            rows.push(row);
            row = undefined;
          }
        }
      }
      return rows;
    },
  };
}
