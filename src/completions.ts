import {
  completeAnyWord,
  snippetCompletion,
  type CompletionContext,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";

const templates = [
  ["titolo", "# ${1:Titolo}\n\n${0}"],
  ["sezione", "## ${1:Sezione}\n\n${0}"],
  ["grassetto", "**${1:testo}**${0}"],
  ["corsivo", "*${1:testo}*${0}"],
  ["barrato", "~~${1:testo}~~${0}"],
  ["link", "[${1:testo}](${2:destinazione})${0}"],
  ["immagine", "![${1:descrizione}](${2:percorso})${0}"],
  ["citazione", "> ${1:Testo}\n\n${0}"],
  ["elenco", "- ${1:Primo elemento}\n- ${2:Secondo elemento}\n${0}"],
  ["numerato", "1. ${1:Primo elemento}\n2. ${2:Secondo elemento}\n${0}"],
  ["attività", "- [ ] ${1:Attività}\n${0}"],
  [
    "tabella",
    "| ${1:Colonna A} | ${2:Colonna B} |\n| --- | --- |\n| ${3:Valore A} | ${4:Valore B} |\n\n${0}",
  ],
  ["codice", "```${1:javascript}\n${2:codice}\n```\n\n${0}"],
  [
    "mermaid",
    "```mermaid\nflowchart LR\n    A[${1:Inizio}] --> B[${2:Fine}]\n```\n\n${0}",
  ],
  ["formula", "$$\n${1:E=mc^2}\n$$\n\n${0}"],
  ["nota", "[^${1:nota}]\n\n[^${1:nota}]: ${2:Testo della nota}\n${0}"],
  ["indice", "[TOC]\n\n${0}"],
  ["yaml", "---\ntitle: ${1:Titolo}\nauthor: ${2:Autore}\n---\n\n${0}"],
];
const languages = [
  "mermaid",
  "typescript",
  "javascript",
  "python",
  "csharp",
  "java",
  "cpp",
  "sql",
  "json",
  "html",
  "css",
  "yaml",
  "bash",
  "powershell",
  "xml",
];
const snippets = templates.map(([name, body]) =>
  snippetCompletion(body, {
    label: "/" + name,
    type: "snippet",
    detail: "Markdown",
  }),
);

export function markdownSuggestions(ctx: CompletionContext) {
  if (ctx.state.selection.ranges.length > 1 || ctx.matchBefore(/\[\[[^\]\n]*/))
    return null;
  const fence = ctx.matchBefore(/(?:\x60{3,}|~{3,})[a-z]*$/i);
  if (fence && ctx.state.doc.lineAt(ctx.pos).from === fence.from) {
    const prefix = fence.text.match(/^(?:\x60+|~+)/)![0];
    return {
      from: fence.from + prefix.length,
      options: languages.map((label) => ({
        label,
        type: "type",
        detail: "Blocco di codice",
      })),
    };
  }
  const before = ctx.matchBefore(/\/[\p{L}]*$/u);
  const syntax = syntaxTree(ctx.state).resolveInner(ctx.pos, -1);
  for (let node: typeof syntax | null = syntax; node; node = node.parent)
    if (["FencedCode", "CodeBlock", "InlineCode"].includes(node.name))
      return null;
  if (
    before &&
    (before.from === 0 ||
      /\s/.test(ctx.state.sliceDoc(before.from - 1, before.from)))
  )
    return { from: before.from, options: snippets, validFor: /^\/[\p{L}]*$/u };
  const word = ctx.matchBefore(/[\p{L}\p{N}_]+$/u);
  if (ctx.explicit && !word) return { from: ctx.pos, options: snippets };
  if (!ctx.explicit && (!word || word.text.length < 3)) return null;
  return completeAnyWord(ctx);
}
