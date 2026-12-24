const fs = require("node:fs");
fs.copyFileSync("node_modules/mermaid/dist/mermaid.min.js", "dist/mermaid.js");
fs.copyFileSync("node_modules/mathjax/es5/tex-svg.js", "dist/tex-svg.js");
