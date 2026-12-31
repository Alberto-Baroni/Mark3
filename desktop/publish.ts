import { ui } from "./locale";
import { app, BrowserWindow, dialog } from "electron";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import * as fs from "node:fs/promises";
import { join, dirname, extname, basename } from "node:path";
import { Publication, publicationFormats, usesPandoc } from "./links";
import { findPandoc } from "./pandoc";
import { randomUUID } from "node:crypto";
export type Page = { html: string; name: string; search?: string };
const exec = promisify(execFile);
const esc = (x: string) =>
  x.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const css =
  "body{max-width:860px;margin:3em auto;font:16px/1.6 system-ui;color:#1f2937;padding:0 24px}th,td{border:1px solid #999;padding:6px}table{border-collapse:collapse}img{max-width:100%}pre{white-space:pre-wrap;background:#f4f6fa;padding:1em}figure{text-align:center}a{color:#2451ba}nav a{display:block}nav a[hidden]{display:none}input[type=search]{width:100%;padding:10px;font:inherit}.cover{padding:10em 0;break-after:page}h1,h2,h3{break-after:avoid}figure,tr{break-inside:avoid}@media print{body{margin:0;padding:0}}";
export function documentHtml(title: string, html: string, site = false) {
  const nonce = randomUUID();
  const filter = site
    ? '<input type="search" aria-label="Cerca nel manuale" placeholder="Cerca nel manuale"><script nonce="' +
      nonce +
      '">document.querySelector("input").oninput=function(){for(const link of document.querySelectorAll("nav a[data-text]"))link.hidden=!link.dataset.text.toLowerCase().includes(this.value.toLowerCase())}</script>'
    : "";
  return (
    '<!doctype html><html lang="it"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; script-src \'nonce-' +
    nonce +
    "'; style-src 'unsafe-inline'\"><title>" +
    esc(title) +
    "</title><style>" +
    css +
    "</style><body>" +
    filter +
    html +
    "</body></html>"
  );
}
export function pandoc() {
  const file = findPandoc(app.isPackaged ? dirname(process.execPath) : app.getAppPath(), app.isPackaged);
  if (!file) throw Error(
    ui("Pandoc assente. Installa Pandoc da pandoc.org o, su Windows, copia pandoc.exe nella cartella pandoc accanto a Mark3.exe."),
  );
  return file;
}
export function ebookConvert() {
  for (const root of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]]) {
    if (!root) continue;
    const file = join(root, "Calibre2", "ebook-convert.exe");
    if (existsSync(file)) return file;
  }
  return "ebook-convert";
}
export async function publish(
  win: BrowserWindow,
  o: Publication,
  pages: Page[],
) {
  const format = o.format;
  if (!publicationFormats.includes(format) || !pages.length)
    throw Error(ui("Formato o selezione non valida"));
  const convert = usesPandoc(format);
  if (convert)
    await exec(pandoc(), ["--version"], { windowsHide: true }).catch(() => {
      throw Error(
        ui("Impossibile avviare Pandoc. Verifica l’installazione o la copia portatile."),
      );
    });
  const template: string[] = [];
  if (o.template && format === "docx") {
    const result = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [{ name: ui("Modello Word"), extensions: ["docx"] }],
    });
    if (result.canceled) return;
    template.push("--reference-doc=" + result.filePaths[0]);
  }
  const ext = format === "site" ? "html" : format;
  const choice = await dialog.showSaveDialog(win, {
    defaultPath: (format === "site" ? "index" : ui("Manuale")) + "." + ext,
    filters: [{ name: format, extensions: [ext] }],
  });
  if (choice.canceled || !choice.filePath) return;
  const dest = choice.filePath;
  if (extname(dest).toLowerCase() !== "." + ext)
    throw Error(ui("Estensione richiesta .") + ext);
  const nav = (site: boolean) =>
    "<nav>" +
    pages
      .map(
        (p, i) =>
          "<a " +
          (site
            ? 'data-text="' +
              esc(p.name + " " + (p.search ?? "")).replaceAll('"', "&quot;") +
              '" '
            : "") +
          'href="' +
          (site ? "capitolo-" + i + ".html" : "#c" + i) +
          '">' +
          (o.numbers ? i + 1 + ". " : "") +
          esc(p.name) +
          "</a>",
      )
      .join("") +
    "</nav>";
  const cover = o.cover ? '<h1 class="cover">' + esc(o.title) + "</h1>" : "";
  const body =
    (convert ? "" : cover) +
    (o.toc && !convert ? nav(false) : "") +
    pages.map((p) => p.html).join("\n\n");
  const full = documentHtml(o.title, body);
  if (format === "site") {
    const folder = await fs.mkdtemp(join(dirname(dest), "pagine-"));
    const dir = basename(folder) + "/";
    for (const [i, p] of pages.entries())
      await fs.writeFile(
        join(folder, "capitolo-" + i + ".html"),
        documentHtml(p.name, nav(true) + p.html, true),
      );
    await fs.writeFile(
      dest,
      documentHtml(
        o.title,
        cover +
          nav(true).replaceAll('href="capitolo-', 'href="' + dir + "capitolo-"),
        true,
      ),
    );
  } else if (format === "html" || format === "md")
    await fs.writeFile(
      dest,
      format === "html" ? full : pages.map((p) => p.html).join("\n\n"),
    );
  else {
    const tmp = await fs.mkdtemp(join(app.getPath("temp"), "mark3-"));
    try {
      const input = join(tmp, "manual.html");
      await fs.writeFile(input, full);
      if (format === "pdf") {
        const print = new BrowserWindow({
          show: false,
          webPreferences: { javascript: false, sandbox: true },
        });
        try {
          await print.loadFile(input);
          const m = Math.max(0, Math.min(50, o.margin)) / 25.4;
          const data = await print.webContents.printToPDF({
            pageSize: "A4",
            printBackground: true,
            margins: { top: m, left: m, right: m, bottom: m },
            displayHeaderFooter: true,
            headerTemplate: "<div></div>",
            footerTemplate:
              '<div style="font-size:10px;width:100%;text-align:center">' +
              esc(o.footer) +
              ' · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
          });
          await fs.writeFile(dest, data);
        } finally {
          print.destroy();
        }
      } else {
        const out = join(tmp, "converted." + ext);
        const intermediate = format === "mobi" ? join(tmp, "manual.epub") : out;
        const args = [
          input,
          "--from=html+tex_math_dollars",
          "--standalone",
          "--metadata",
          "lang=it",
          "-o",
          intermediate,
          ...template,
        ];
        if (o.cover || format === "epub" || format === "mobi")
          args.push("--metadata", "title=" + o.title);
        if (o.toc) args.push("--toc");
        if (format === "tex") args.push("--extract-media=risorse");
        await exec(pandoc(), args, {
          cwd: tmp,
          windowsHide: true,
          timeout: 120000,
        });
        if (format === "mobi") {
          const options = o.toc ? ["--toc-title", ui("Indice")] : ["--no-inline-toc"];
          try {
            await exec(ebookConvert(), [intermediate, out, ...options], {
              cwd: tmp,
              windowsHide: true,
              timeout: 120000,
              maxBuffer: 8 * 1024 * 1024,
            });
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT")
              throw Error(ui("Installa Calibre o aggiungi ebook-convert al PATH per esportare in MOBI."));
            throw error;
          }
        }
        if (format === "tex" && existsSync(join(tmp, "risorse"))) {
          const folder = await fs.mkdtemp(join(dirname(dest), "media-"));
          await fs.cp(join(tmp, "risorse"), folder, { recursive: true });
          await fs.writeFile(
            dest,
            (await fs.readFile(out, "utf8")).replaceAll(
              "risorse/",
              basename(folder) + "/",
            ),
          );
        } else await fs.copyFile(out, dest);
      }
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  }
  return dest;
}
