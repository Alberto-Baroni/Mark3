import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
const core = createHighlighterCore({
  engine: createJavaScriptRegexEngine(),
  themes: [import("shiki/themes/github-light.mjs")],
  langs: [
    import("shiki/langs/javascript.mjs"),
    import("shiki/langs/typescript.mjs"),
    import("shiki/langs/python.mjs"),
    import("shiki/langs/csharp.mjs"),
    import("shiki/langs/java.mjs"),
    import("shiki/langs/cpp.mjs"),
    import("shiki/langs/sql.mjs"),
    import("shiki/langs/json.mjs"),
    import("shiki/langs/html.mjs"),
    import("shiki/langs/css.mjs"),
    import("shiki/langs/yaml.mjs"),
    import("shiki/langs/bash.mjs"),
    import("shiki/langs/powershell.mjs"),
    import("shiki/langs/xml.mjs"),
  ],
});
export async function highlight(code: string, lang: string) {
  const h = await core;
  if (h.getLoadedLanguages().includes(lang))
    return h.codeToHtml(code, { lang, theme: "github-light" });
}
