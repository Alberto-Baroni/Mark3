const fs = require("node:fs");
fs.mkdirSync("dist/dict", { recursive: true });
for (const lang of ["it", "en", "en-gb", "de", "fr", "es"])
  for (const ext of ["aff", "dic"])
    fs.copyFileSync(
      "node_modules/dictionary-" + lang + "/index." + ext,
      "dist/dict/" + lang + "." + ext,
    );

fs.copyFileSync("node_modules/mermaid/dist/mermaid.min.js", "dist/mermaid.js");
fs.copyFileSync("node_modules/mathjax/es5/tex-svg.js", "dist/tex-svg.js");
