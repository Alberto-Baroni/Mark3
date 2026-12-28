# Mark3

Mark3 is an offline Markdown editor for Windows x64. Open a single file or a folder of Markdown documents, edit and preview the source, and publish individual documents or collections. The desktop app loads its interface locally and requires no web server.

## Project specifications

| Area | Implementation |
| --- | --- |
| Desktop | Electron 45 and TypeScript. The main process handles file access and native dialogs. A preload bridge connects it to the sandboxed React 19 interface. |
| Editing | CodeMirror 6 with tabs, live rendering, split preview, Markdown linting and offline Hunspell dictionaries for English (US and UK), Italian, French, German and Spanish. |
| Documents | UTF-8 `.md` and `.markdown` files. Mark3 checks for external changes before saving and keeps recovery drafts. Creating new files requires hard-link support, available on NTFS. |
| Rendering | markdown-it and DOMPurify for previews, Shiki for code highlighting, MathJax for equations and Mermaid for diagrams. |
| Navigation | SQLite FTS5 full-text search, document outlines, backlinks and an interactive link graph. |
| Publishing | HTML, static sites, PDF via Chromium, and DOCX, EPUB 3 and LaTeX via Pandoc. |

Git history requires Git on `PATH`. The optional AI assistant, vector search and repository chat use a configured local or private-network model service. Mark3 does not download models. Check the endpoint before indexing, as document passages are sent to the embedding service.

## Connect an MCP client

Open a library and choose **MCP → Avvia MCP**. Copy the private configuration into your client and call `mark3_status`. The local server can inspect the document graph, recent files in this library, formulas, multilingual spelling and vector index statistics. Write access also allows formula edits and changes to persistent reading preferences. See the [MCP guide](docs/mark3-1.4.0-mcp.md) for permissions, tools and examples.

## Create a custom theme

Save the following example as `forest.css` in UTF-8. You can load it directly in Mark3 without rebuilding the app.

```css
.app {
  --paper: #fcfdf9;
  --panel: #eef4ed;
  --ink: #20372d;
  --brand: #146044;
  --tint: #d7eddf;
  --accent: #176346;
}

.app.dark {
  --paper: #192922;
  --panel: #112019;
  --ink: #e4f2e9;
  --brand: #96dfb6;
  --tint: #244635;
}
```

1. Open **Impostazioni → Aspetto ed editor → Tema CSS locale → Carica CSS** and select `forest.css`.
2. Switch between **Tema scuro** and **Tema chiaro** in the toolbar. Check the text, active tab and buttons in both modes.
3. Mark3 saves a copy of the CSS in your local profile and applies it automatically on startup. You can move or delete the original file. To apply edits or replace the theme, use **Carica CSS** again.
4. To remove the saved copy, choose **Ripristina tema** in the same settings panel or press **Shift+Esc**. Mark3 keeps your light or dark mode preference and uses the built-in theme on subsequent launches.

Rules under `.app` apply in both modes. Use `.app.dark` for dark mode overrides or `.app:not(.dark)` for light mode only. See [src/style.css](src/style.css) for the full palette, including `--hover`, `--line` and `--muted`.

Keep the file self-contained. Mark3 rejects CSS containing `@import`, `url(` or `</style`, even in comments. If you see “Il tema deve essere autonomo”, remove those references and reload the file.

## Build and run from source

Use PowerShell from the repository root on Windows x64. Install Node.js 22.13 or later with npm. Internet access is needed for the initial dependency and Pandoc downloads.

```powershell
npm ci
.\tools\pandoc.ps1
npm run build
```

The [Pandoc setup script](tools/pandoc.ps1) downloads Pandoc 3.15, verifies its SHA-256 checksum and extracts it to `tools\pandoc-3.15\`. You can skip this step for basic editing. Packaging requires the local copy even if Pandoc is on `PATH`.

The build checks TypeScript, compiles the Electron main process and preload into `build\`, bundles the interface with Vite into `build\renderer\` and copies the offline assets.

Each of these commands rebuilds the app automatically.

| Command | Purpose |
| --- | --- |
| `npm start` | Launch Mark3 in Electron. |
| `npm test` | Run the Node.js test suite. |
| `npm run test:ui` | Run the Playwright desktop UI tests. |
| `npm run acceptance` | Run the acceptance tests against a copy of the examples. |

## Package and deploy on Windows

Close any running copy from `release\win-unpacked\` and run one packaging command at a time. To build the installer and ZIP, run

```powershell
npm run package
```

For an unpacked build only, use `npm run package -- --dir`. Both commands run the build and [packaging script](tools/package.cjs). Running `npx electron-builder --win --x64` directly bypasses the project's bundling and resource configuration.

Choose a deployment method from the contents of `release\`.

| Artifact | Deployment |
| --- | --- |
| NSIS setup executable | Run the installer on the target PC, choose the installation directory and launch Mark3. The default installation is per user. |
| ZIP archive | Extract the entire archive to a writable folder and run `Mark3.exe`. Keep the executable and its supporting files together. |
| `win-unpacked\` | Run `release\win-unpacked\Mark3.exe` directly for local verification. |

The package includes Electron, Pandoc, dictionaries, examples and third-party notices. End users do not need Node.js or npm. To verify the deployment, open a sample Markdown file, check its preview and export it to PDF and DOCX to exercise both export engines.

## Further reading

The [architecture notes](docs/architettura.md), [Git history guide](docs/storico-git.md) and [vector search guide](docs/mark3-1.6.0-ricerca.md) are in Italian. Mark3 is distributed under the [MIT license](LICENSE). See `resources\NOTICES.txt` and `resources\tools\pandoc-3.15\` for bundled component notices.

