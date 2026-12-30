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
| Publishing | HTML, static sites, PDF via Chromium, DOCX, EPUB 3 and LaTeX via Pandoc, and MOBI via Pandoc and Calibre. |

Git history requires Git on `PATH`. The optional AI features support local and private-network servers. Mark3 does not download models. Check the endpoint before indexing, as document passages are sent to the embedding service.

## Use OpenAI or Claude

1. Open **Impostazioni → Assistente IA** and select **OpenAI** or **Claude (Anthropic)**. Mark3 uses the provider’s fixed HTTPS endpoint.
2. Enter your API key. Choose **Salva chiave** to reuse it after restart. Mark3 stores it encrypted with Electron safeStorage (Windows DPAPI) in the user profile. Keys are separate for each service, profile and base URL. Use **Sostituisci chiave** or **Rimuovi chiave** to update or delete it. Unsaved keys last for the current session only.
3. Use the suggested model, enter a model ID or choose **Carica modelli** and select a model that supports [Chat Completions](https://developers.openai.com/api/docs/api-reference/chat/create) or [Claude Messages](https://platform.claude.com/docs/en/api/messages/create).

Generating sends the prompt and selected context to the provider and may incur API charges. Repository indexing and search continue to use the separately configured embedding server. To use the cloud assistant in repository chat, enable the checkbox in the repository search panel each time you open it. Chat sends the question, up to five source passages with file references and up to two past exchanges.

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

Use PowerShell from the repository root on Windows x64. Install Node.js 24 or later with npm. Internet access is needed for the initial dependency and third-party source downloads.

```powershell
npm ci
npm run build
```

For MOBI export, install [Calibre](https://calibre-ebook.com/download_windows) separately in its default Windows location or add the folder containing `ebook-convert` to `PATH` and restart Mark3. Mark3 converts a temporary EPUB locally and saves only the MOBI file.

For DOCX, EPUB, LaTeX and MOBI, install [Pandoc](https://pandoc.org/installing.html) separately and restart Mark3. For portable use, extract the official Windows ZIP and place the executable at `pandoc\pandoc.exe` next to `Mark3.exe`. Mark3 checks this folder first, then standard Windows installations and the directories on `PATH`. Keep your portable copy when moving or upgrading the app. PDF, Markdown, HTML and offline sites work without Pandoc.

For development only, [tools/pandoc.ps1](tools/pandoc.ps1) downloads Pandoc 3.15, verifies its SHA-256 checksum and extracts it to `tools\pandoc-3.15\`. Run it if needed before acceptance tests. Packaging excludes this copy.

The build checks TypeScript, compiles the Electron main process and preload into `build\`, bundles the interface with Vite into `build\renderer\` and copies the offline assets.

Each of these commands rebuilds the app automatically.

| Command | Purpose |
| --- | --- |
| `npm start` | Launch Mark3 in Electron. |
| `npm test` | Run the Node.js test suite. |
| `npm run test:ui` | Run the Playwright desktop UI tests. |
| `npm run acceptance` | Run the acceptance tests against a copy of the examples. |

With Calibre available, set `$env:MARK3_TEST_MOBI='1'` in PowerShell before running `npm run acceptance` to include MOBI export and verify chapter order by converting the book back to text.

## Package and deploy on Windows

Close any running copy from `release\win-unpacked\` and run one packaging command at a time. To build the installer and ZIP, run

```powershell
npm run package
```

For an unpacked build only, use `npm run package -- --dir`. Both commands run the build and [packaging script](tools/package.cjs). Running `npx electron-builder --win --x64` directly bypasses the project's bundling and resource configuration.

Use `npm run package -- --preview` for an isolated test build in `release\preview-<version>\` without creating or replacing the signed update manifest. The packager downloads the [pinned third-party materials](tools/third-party.json) into `build\third-party-cache` once. It verifies their SHA-256 hashes on every run. Review version pins, sources and notices when updating the spellchecker or dictionaries.

Choose a deployment method from the contents of `release\`.

| Artifact | Deployment |
| --- | --- |
| `Aggiorna Mark3 <version>.cmd` | To update an existing Windows installation, save your work, close Mark3 and run this file beside the matching setup executable. It passes `--updated` to NSIS to reuse the installation directory and preserve shortcuts. Do not uninstall first. |
| NSIS setup executable | Run the installer on the target PC, choose the installation directory and launch Mark3. The default installation is per user. |
| ZIP archive | Extract the entire archive to a writable folder and run `Mark3.exe`. Keep the executable and its supporting files together. |
| `win-unpacked\` | Run `release\win-unpacked\Mark3.exe` directly for local verification. |

The package includes Electron, dictionaries, examples, third-party notices and spellchecker sources. End users do not need Node.js or npm. To verify the deployment, export a sample to PDF and, with Pandoc available, DOCX.

## In-place updates from Mark3 1.9.0

Open **Guida → Verifica aggiornamenti**. Select **GitHub Releases** (public releases of `Alberto-Baroni/Mark3`) or **Scegli cartella…** for a local path, UNC share, or Teams/SharePoint library synchronized in File Explorer with OneDrive. A Teams web link is not a filesystem path. Each user selects their own local folder. **Verifica all’avvio** is optional and only checks metadata. **Verifica ora** checks immediately.

Choose **Scarica aggiornamento**, then **Installa e riavvia**. The second action is available on an installed Windows copy. Mark3 asks to save changes before starting NSIS in update mode. The ZIP is for manual deployment. Version 1.8 and earlier need a first manual upgrade with the matching `Aggiorna Mark3` command.

### Publishing a signed release

1. Increment the stable version in the package and lock files. Add release notes in `docs/mark3-X.Y.Z.md`. Build with `npm run package` on a trusted Windows machine.
2. The release script signs metadata with the Ed25519 private key at `%LOCALAPPDATA%\Mark3Release\signing.pem` or the file specified by `MARK3_SIGNING_KEY`. Keep a secure backup outside Git and shared folders. The matching public key is embedded in `desktop/updates.ts`. Machines without the key produce local installers only. Always check that the manifest version matches the installer.
3. Distribute **only** `Mark3-Setup-X.Y.Z.exe` and `mark3-update.json` for the integrated updater. For Teams, copy the EXE first, wait for synchronization, then replace the manifest. For GitHub, attach both to the same draft release before publishing it as the latest stable release. Do not rename either file. Private repositories require a different distribution channel such as the synchronized folder.
4. Run `node tests/updates.cjs` after packaging to check the signed release, local download and simulated GitHub source with temporary profiles.

Mark3 checks the signed manifest and SHA-512 of the full installer. This is separate from Windows Authenticode. No GitHub token or Microsoft account credentials are stored by Mark3. The updater does not use `latest.yml` or differential downloads.

For manual downloads, publish the ZIP and both detached Ed25519 signatures (`.exe.sig` and `.zip.sig`) alongside the installer and manifest. Each signature covers the exact bytes of its matching file. From a trusted checkout after building, verify a download with Node.js, replacing the path as needed.

```powershell
node -e "const fs=require('node:fs'),f=process.argv[1];if(!require('node:crypto').verify(null,fs.readFileSync(f),require('./build/updates.js').publicKey,fs.readFileSync(f+'.sig')))throw Error('Invalid signature');console.log('Signature OK')" .\release\Mark3-Setup-1.9.1.exe
```

## Further reading

The [architecture notes](docs/architettura.md), [Git history guide](docs/storico-git.md) and [vector search guide](docs/mark3-1.6.0-ricerca.md) are in Italian. Mark3's original code is distributed under the [MIT license](LICENSE), included as `resources\LICENSE.txt`. Third-party components retain their own licenses. See `resources\NOTICES.txt`, `resources\third-party\README.txt` and the [component guide](tools/THIRD-PARTY.txt).

