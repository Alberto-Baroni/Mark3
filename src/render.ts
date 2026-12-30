import { ui } from "./locale";
import MarkdownIt from "markdown-it";
import tasks from "markdown-it-task-lists";
import notes from "markdown-it-footnote";
import tex from "markdown-it-texmath";
import clean from "dompurify";
import { wikiMarkdown, slug } from "../desktop/links";

const md = new MarkdownIt({ html: false })
  .use(tasks)
  .use(notes)
  .use(tex, {
    engine: {
      renderToString: (s: string, o: { displayMode: boolean }) =>
        '<span class="formula" data-display="' +
        o.displayMode +
        '">' +
        md.utils.escapeHtml(s) +
        "</span>",
    },
  });
md.core.ruler.push("source-lines", ({ tokens, env }) => {
  if (typeof env.lineOffset !== "number") return;
  for (const token of tokens) {
    if (token.map && token.nesting === 1 && !token.hidden)
      token.attrSet("data-source-line", String(token.map[0] + env.lineOffset + 1));
  }
});
export function markup(text: string, sourceLines = false) {
  if (
    /^---\r?\n(?:(?!^---[ \t]*\r?$)[^\n]*\n)*---\s*$/m.test(text) &&
    text
      .trimEnd()
      .split("\n")
      .filter((l) => l.trim() === "---").length === 2 &&
    text.trimEnd().endsWith("---")
  )
    return ui("<small>Metadati YAML · clic per modificare</small>");
  const root = document.createElement("div");
  const yaml = text.match(/^---\r?\n[\s\S]*?\n---[ \t]*(?:\r?\n|$)/)?.[0] ?? "";
  root.innerHTML = clean.sanitize(
    md.render(
      wikiMarkdown(text.slice(yaml.length)),
      sourceLines ? { lineOffset: yaml.split("\n").length - 1 } : {},
    ),
  );
  const used = new Set<string>();
  root.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach((h) => {
    const base = slug(h.textContent || "");
    let id = base,
      n = 1;
    while (used.has(id)) id = base + "-" + n++;
    used.add(id);
    h.id = id;
  });
  for (const p of root.querySelectorAll("p"))
    if (p.textContent === "[TOC]") {
      if (!root.querySelector("h1,h2,h3,h4,h5,h6")) continue;
      const nav = document.createElement("nav");
      if (p.dataset.sourceLine) nav.dataset.sourceLine = p.dataset.sourceLine;
      for (const h of root.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
        const b = document.createElement("button");
        b.textContent = h.textContent;
        b.className = h.tagName;
        b.dataset.target = h.id;
        nav.append(b);
      }
      p.replaceWith(nav);
    }
  for (const img of root.querySelectorAll("img")) {
    img.dataset.path = img.getAttribute("src") || "";
    img.removeAttribute("src");
  }
  return root.innerHTML;
}
const global = window as any;
let sequence = 0;
function load(file: string) {
  return new Promise<void>((ok, fail) => {
    const s = document.createElement("script");
    s.src = "./" + file + ".js";
    s.onload = () => ok();
    s.onerror = fail;
    document.head.append(s);
  });
}
let mermaid: Promise<void> | undefined, math: Promise<void> | undefined;
export async function diagram(code: string) {
  await (mermaid ??= load("mermaid").then(() =>
    global.mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      suppressErrorRendering: true,
    }),
  ));
  const { svg } = await global.mermaid.render("diagram" + ++sequence, code);
  const container = document.createElement("div");
  container.innerHTML = clean.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["foreignObject", "a", "image"],
  });
  const el = container.querySelector("svg")!;
  el.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const box = el.viewBox.baseVal;
  if (box.width) {
    el.setAttribute("width", String(box.width));
    el.setAttribute("height", String(box.height));
  }
  return el.outerHTML;
}
export function blocks(text: string) {
  const yaml = text.match(/^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/)?.[0];
  const count = yaml?.trimEnd().split("\n").length ?? 0;
  const ranges: [number, number][] = count ? [[0, count]] : [];
  return ranges.concat(
    md
      .parse(text, {})
      .flatMap((t) =>
        t.level === 0 && t.map && t.type !== "inline" && t.map[0] >= count
          ? [t.map]
          : [],
      ),
  );
}
export function svgUrl(svg: string) {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
export async function png(svg: string) {
  const img = new Image();
  img.src = svgUrl(svg);
  await img.decode();
  const canvas = document.createElement("canvas"),
    s = Math.min(3, 4096 / Math.max(img.width, img.height));
  canvas.width = img.width * s;
  canvas.height = img.height * s;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL();
}
export async function typeset(el: HTMLElement) {
  if (!math) {
    global.MathJax = {
      startup: { typeset: false },
      svg: { fontCache: "none" },
      options: { enableMenu: false },
      tex: { packages: { "[-]": ["autoload", "require"] } },
    };
    math = load("tex-svg").then(() => global.MathJax.startup.promise);
  }
  await math;
  const value = el.textContent || "";
  const result = await global.MathJax.tex2svgPromise(value, {
    display: el.dataset.display === "true",
  });
  if (result.querySelector("[data-mjx-error]"))
    throw Error(
      result.querySelector("[data-mjx-error]").getAttribute("data-mjx-error"),
    );
  el.dataset.tex = value;
  el.innerHTML = clean.sanitize(result.innerHTML, {
    USE_PROFILES: { svg: true },
    FORBID_TAGS: ["a", "image", "foreignObject"],
  });
}
export async function imageSource(id: string, url: string, key: string) {
  if (/^data:/i.test(url)) {
    if (
      url.length > Math.ceil((20 * 1024 * 1024) / 3) * 4 + 32 ||
      !/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+={0,2}$/i.test(url)
    )
      return { error: ui("Immagine incorporata non valida o troppo grande") };
    return { src: url };
  }
  if (/^(?:[a-z][\w+.-]*:|[\\/]{2})/i.test(url) && !/^[a-z]:[\\/]/i.test(url))
    return { error: ui("Immagine esterna non disponibile offline") };
  return window.mark3.image(id, url, key);
}

export async function enrich(
  root: HTMLElement,
  id: string,
  key = "",
  exporting = false,
) {
  const warnings: string[] = [];
  await Promise.all(
    [
      ...root.querySelectorAll<HTMLElement>(
        "img[data-path],.formula,pre>code[class]",
      ),
    ].map(async (el) => {
      try {
        if (el instanceof HTMLImageElement) {
          const result = await imageSource(id, el.dataset.path!, key);
          el.removeAttribute("data-path");
          if ("error" in result) {
            const label = el.alt || ui("Immagine");
            const note = document.createElement("small");
            note.className = "problem";
            note.textContent = label + " · " + result.error;
            el.replaceWith(note);
            warnings.push(note.textContent);
          } else el.src = result.src;
        } else if (el.classList.contains("formula")) await typeset(el);
        else {
          const lang = el.className.replace("language-", "").toLowerCase();
          if (lang === "mermaid") {
            const svg = await diagram(el.textContent || "");
            const figure = document.createElement("figure"),
              img = new Image();
            img.src = svgUrl(svg);
            img.alt = ui("Diagramma Mermaid");
            figure.append(img);
            if (!exporting)
              for (const label of ["Zoom", "SVG", "PNG"]) {
                const b = document.createElement("button");
                b.textContent = label;
                b.onclick = async (e) => {
                  e.stopPropagation();
                  if (label === "Zoom") figure.classList.toggle("zoom");
                  else
                    try {
                      await window.mark3.graphic(
                        label,
                        label === "SVG" ? svg : await png(svg),
                      );
                    } catch (e) {
                      b.title = String(e);
                      b.textContent = ui("Errore");
                    }
                };
                figure.append(b);
              }
            el.parentElement?.replaceWith(figure);
          } else {
            const html = await (
              await import("./highlight")
            ).highlight(el.textContent || "", lang);
            if (html && el.parentElement) el.parentElement.outerHTML = html;
          }
        }
      } catch (e) {
        const msg = String(e).slice(0, 300);
        warnings.push(msg);
        const note = document.createElement("small");
        note.className = "problem";
        note.textContent = msg;
        el.after(note);
      }
    }),
  );
  return warnings;
}
