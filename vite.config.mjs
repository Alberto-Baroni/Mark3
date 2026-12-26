import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  // The lint worker cannot use the DOM-based HTML entity decoder.
  resolve: {
    alias: {
      "decode-named-character-reference": fileURLToPath(
        import.meta.resolve("decode-named-character-reference"),
      ),
    },
  },
  build: {
    outDir: "build/renderer",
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
