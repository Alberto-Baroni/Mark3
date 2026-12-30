import { ui } from "./locale";
import { markup, enrich, png, imageSource } from "./render";
import { decode, slug, resolveId, refs, Publication, usesPandoc } from "../desktop/links";
import type { DocumentTab } from "./editor";
export function destination(id: string, href: string, files: string[]) {
  const wiki = href.startsWith("#wiki:");
  const url = wiki ? decode(href.slice(6)) : href;
  const [path, hash = ""] = url.split("#");
  return {
    target: resolveId(id, path, files, wiki),
    hash: wiki && hash ? slug(decode(hash)) : decode(hash),
  };
}
export async function publish(
  o: Publication,
  ids: string[],
  files: string[],
  tabs: DocumentTab[],
) {
  const pages = [],
    warnings: string[] = [];
  const office = usesPandoc(o.format);
  for (const [i, id] of ids.entries()) {
    const doc = tabs.find((t) => (t.id ?? t.key) === id);
    const text = doc?.text ?? (await window.mark3.source(id));
    const name = doc?.name ?? id.split("/").pop()!;
    if (o.format === "md") {
      let raw = text;
      for (const r of refs(text).reverse()) {
        if (r.image) {
          try {
            const img = await imageSource(id, r.url, doc?.key ?? "");
            if ("error" in img) warnings.push(r.url + " · " + img.error);
            else raw = raw.slice(0, r.start) + img.src + raw.slice(r.end);
          } catch {
            warnings.push(r.url);
          }
        } else {
          const idx = ids.indexOf(resolveId(id, r.url, files, r.wiki) ?? "");
          if (idx < 0) {
            warnings.push(r.url);
            continue;
          }
          const address =
            "#c" +
            idx +
            (r.url.includes("#")
              ? "-" + slug(decode(r.url.split("#")[1]))
              : "");
          if (r.wiki) {
            const end = raw.indexOf("]]", r.end);
            raw =
              raw.slice(0, r.start - 2) +
              "[" +
              (raw.slice(r.end + 1, end) || r.url) +
              "](" +
              address +
              ")" +
              raw.slice(end + 2);
          } else raw = raw.slice(0, r.start) + address + raw.slice(r.end);
        }
      }
      raw = raw.replace(
        /^(#{1,6}) (.+)$/gm,
        (_, h, title) =>
          '<a id="c' + i + "-" + slug(title) + '"></a>\n' + h + " " + title,
      );
      pages.push({ name, html: '<a id="c' + i + '"></a>\n\n' + raw });
      continue;
    }
    const root = document.createElement("div");
    root.innerHTML = markup(text);
    warnings.push(...(await enrich(root, id, doc?.key, true)));
    for (const b of root.querySelectorAll<HTMLElement>("nav button")) {
      const a = document.createElement("a");
      a.href = "#" + b.dataset.target;
      a.textContent = b.textContent;
      b.replaceWith(a);
    }
    for (const a of root.querySelectorAll("a")) {
      const href = a.getAttribute("href") || "";
      if (/^https?:|^mailto:/i.test(href)) continue;
      const { target, hash } = destination(id, href, files);
      const idx = ids.indexOf(target ?? "");
      if (idx === -1) {
        warnings.push(name + " → " + href);
        a.removeAttribute("href");
        continue;
      }
      a.setAttribute(
        "href",
        (o.format === "site" && idx !== i ? "capitolo-" + idx + ".html" : "") +
          "#c" +
          idx +
          (hash ? "-" + hash : ""),
      );
    }
    for (const h of root.querySelectorAll("[id]")) h.id = "c" + i + "-" + h.id;
    const heading = root.querySelector("h1,h2,h3");
    if (o.numbers && heading) heading.prepend(i + 1 + ". ");
    if (office) {
      for (const el of root.querySelectorAll<HTMLElement>("[data-tex]")) {
        const svg = el.querySelector("svg");
        if (o.format === "mobi" && svg) {
          const img = new Image();
          img.alt = el.dataset.tex ?? "";
          img.src = await png(new XMLSerializer().serializeToString(svg));
          el.replaceWith(img);
          continue;
        }
        const delim = el.dataset.display === "true" ? "$$" : "$";
        el.replaceWith(delim + el.dataset.tex + delim);
      }
      for (const img of root.querySelectorAll("img")) {
        if (img.src.startsWith("data:image/svg+xml"))
          img.src = await png(
            img.src.includes(";base64,")
              ? new TextDecoder().decode(
                  Uint8Array.from(atob(img.src.split(",")[1]), (c) =>
                    c.charCodeAt(0),
                  ),
                )
              : decode(img.src.slice(img.src.indexOf(",") + 1)),
          );
      }
    }
    pages.push({
      name,
      search: o.format === "site" ? (root.textContent ?? "") : undefined,
      html: '<div id="c' + i + '">' + root.innerHTML + "</div>",
    });
  }
  if (o.format !== "md") {
    const anchors = new Set(
      pages.flatMap((p) =>
        Array.from(p.html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]),
      ),
    );
    for (const page of pages)
      for (const m of page.html.matchAll(
        /href="(?:capitolo-\d+\.html)?#([^"]+)"/g,
      ))
        if (!anchors.has(m[1])) warnings.push(page.name + " → #" + m[1]);
  }
  if (
    warnings.length &&
    !window.confirm(
      ui("Risorse assenti, non valide o escluse:\n") +
        warnings.slice(0, 12).join("\n") +
        ui("\nContinuare?"),
    )
  )
    return;
  return window.mark3.publish(o, pages);
}
