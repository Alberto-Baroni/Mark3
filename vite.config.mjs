import { defineConfig } from "vite";
export default defineConfig({
  build: {
    commonjsOptions: { ignore: ["katex"] },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/@lezer/")) return "syntax";
          if (id.includes("/node_modules/@codemirror/")) return "editor";
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id))
            return "react";
        },
      },
    },
  },
});
