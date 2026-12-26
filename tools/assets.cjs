const fs = require("node:fs");
const renderer = "build/renderer";
fs.mkdirSync(renderer + "/dict", { recursive: true });
for (const lang of ["it", "en", "en-gb", "de", "fr", "es"])
  for (const ext of ["aff", "dic"])
    fs.copyFileSync(
      "node_modules/dictionary-" + lang + "/index." + ext,
      renderer + "/dict/" + lang + "." + ext,
    );

fs.copyFileSync("node_modules/mermaid/dist/mermaid.min.js", renderer + "/mermaid.js");
fs.copyFileSync("node_modules/mathjax/es5/tex-svg.js", renderer + "/tex-svg.js");
