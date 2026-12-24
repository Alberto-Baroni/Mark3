import MarkdownIt from "markdown-it";
const parser = new MarkdownIt();
const front = /^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/;
export function yamlLanguage(text: string) {
  return text
    .match(front)?.[0]
    .match(/^lang(?:uage)?:[ \t]*["']?([\w-]+)/im)?.[1]
    ?.replace("_", "-")
    .toLowerCase();
}
export function blocks(text: string) {
  const header = text.match(front)?.[0] ?? "";
  const lines = [header.length];
  const body = text.slice(header.length);
  for (const m of body.matchAll(/\n/g))
    lines.push(header.length + m.index! + 1);
  return parser.parse(body, {}).flatMap((t) => {
    if (!t.map || !["fence", "code_block", "html_block"].includes(t.type))
      return [];
    const from = lines[t.map[0]],
      to = lines[t.map[1]] ?? text.length;
    return [
      {
        from,
        to,
        code: t.content.replace(/\n$/, ""),
        mermaid: t.type === "fence" && /^mermaid(?:\s|$)/i.test(t.info.trim()),
        marker: t.markup,
        nested: t.level > 0,
      },
    ];
  });
}
const blank = (s: string) => s.replace(/[^\n]/g, " ");
export function prose(text: string) {
  let start = 0,
    out = "";
  for (const b of blocks(text)) {
    out += text.slice(start, b.from) + blank(text.slice(b.from, b.to));
    start = b.to;
  }
  return (out + text.slice(start))
    .replace(front, blank)
    .replace(
      /`+[^`]*`+|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\\\[[\s\S]*?\\\]|\\\(.*?\\\)|<!--[\s\S]*?-->|<[^>\n]+>|\[\[[^\]\n]*?(?:\||\]\])|\]\([^)\n]*\)|\[\^[^\]\n]+\]|\[TOC\]|^\s*\[[^\]\n]+\]:\s*\S+|https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w.-]+|\[[ xX]\](?=\s)|\{#[^}]+\}/gim,
      blank,
    );
}
