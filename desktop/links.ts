export function slug(s: string) {
  return (
    s
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s+/g, "-") || "titolo"
  );
}
export function decode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
export function resolveId(
  from: string,
  url: string,
  files: string[],
  wiki = false,
) {
  const target = decode(url.split("#")[0]);
  if (!target) return from;
  if (/^([a-z]+:|[/\\])/i.test(target)) return;
  const dest =
    wiki && !target.startsWith(".") ? [] : from.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "..") {
      if (!dest.length) return;
      dest.pop();
    } else if (part && part !== ".") dest.push(part);
  }
  const name = dest.join("/").toLowerCase();
  const hits = files.filter(
    (f) =>
      f.toLowerCase() === name ||
      (wiki && f.replace(/\.md(?:arkdown)?$/i, "").toLowerCase() === name),
  );
  if (hits.length === 1) return hits[0];
  if (!wiki || name.includes("/")) return;
  const short = files.filter(
    (f) =>
      f
        .split("/")
        .pop()!
        .replace(/\.md(?:arkdown)?$/i, "")
        .toLowerCase() === name,
  );
  return short.length === 1 ? short[0] : undefined;
}
export function refs(text: string) {
  const found: {
    start: number;
    end: number;
    url: string;
    wiki: boolean;
    image: boolean;
  }[] = [];
  const pattern =
    /^(?: {0,3})(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*\r?$|(\x60+)[^\n]*?\2|\[\[([^\]\n|]+)(?:\|[^\]\n]*)?\]\]|!?\[[^\]\n]*\]\(<?([^\s)>]+)>?(?:\s+"[^"]*")?\)/gm;
  for (const m of text.matchAll(pattern)) {
    const url = m[3] || m[4];
    if (!url || /^([a-z]+:|\/)/i.test(url)) continue;
    const start =
      m.index! + (m[3] ? 2 : m[0].indexOf(url, m[0].indexOf("](") + 2));
    found.push({
      start,
      end: start + url.length,
      url,
      wiki: !!m[3],
      image: m[0].startsWith("!"),
    });
  }
  return found;
}
export function wikiMarkdown(text: string) {
  for (const r of refs(text).reverse())
    if (r.wiki) {
      const end = text.indexOf("]]", r.end);
      const alias = text.slice(r.end + 1, end) || r.url;
      text =
        text.slice(0, r.start - 2) +
        "[" +
        alias.replace(/[[\]]/g, "") +
        "](#wiki:" +
        encodeURIComponent(r.url) +
        ")" +
        text.slice(end + 2);
    }
  return text;
}
export type Entry = {
  id: string;
  headings: string[];
  links: string[];
  broken: string[];
  meta: string;
  warning?: string;
  ignored?: boolean;
  modified?: boolean;
  untracked?: boolean;
};
export const publicationFormats = [
  "pdf", "html", "docx", "tex", "epub", "mobi", "md", "site",
];
export const usesPandoc = (format: string) =>
  ["docx", "tex", "epub", "mobi"].includes(format);
export type Publication = {
  format: string;
  title: string;
  cover: boolean;
  toc: boolean;
  numbers: boolean;
  margin: number;
  footer: string;
  template: boolean;
};
