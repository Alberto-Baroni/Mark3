# Mark3

[![Mark3 — Offline Markdown editor for Windows and Linux](.github/social-preview.png)](https://github.com/Alberto-Baroni/Mark3/releases/latest)

[Download for Windows x64](https://github.com/Alberto-Baroni/Mark3/releases/latest) · [Linux x64](#linux-x64) · [Privacy policy](PRIVACY.md) · [Code signing policy](CODE_SIGNING.md) · [MIT license](LICENSE)

[![Windows build](https://github.com/Alberto-Baroni/Mark3/actions/workflows/windows.yml/badge.svg?branch=main)](https://github.com/Alberto-Baroni/Mark3/actions/workflows/windows.yml)

Mark3 is a desktop editor for writing technical documentation in Markdown. Open one file or a folder of linked chapters, edit diagrams and equations, then publish the whole manual as a PDF or a browsable offline site. Your documents stay in ordinary UTF-8 `.md` and `.markdown` files.

## Install and try it

1. On Linux, follow the [Linux instructions](#linux-x64). On Windows, open the [latest release](https://github.com/Alberto-Baroni/Mark3/releases/latest). Run the **Setup EXE** for a per-user installation, or extract the **Windows ZIP** to a writable folder and run `Mark3.exe`. Keep the extracted files together. No account, Node.js or web server is required.
2. Choose **Open file** or **Open repository**. A repository can be any folder of Markdown files. Git is optional. To explore the editor, copy the bundled `resources\examples` folder somewhere writable and open its [sample manual](examples/README.md).
3. Switch between **Read**, **Edit**, **Split** and **Live** views. Follow a link to another chapter, double-click an equation to edit it or change the source of a Mermaid diagram.
4. Choose **Export** and select the current document or the whole repository. Try PDF or an offline site first. Both work without additional tools.

The interface is available in English and Italian. This guide uses English labels. See the [menu reference and theme example](docs/desktop-guide.md) for the corresponding controls. Creating new files requires a filesystem that supports hard links, such as NTFS or ext4.

### Linux x64

Build with `npm run package:linux` after `npm ci`, or download the **mark3-linux-x64** artifact from a successful [Linux build](https://github.com/Alberto-Baroni/Mark3/actions/workflows/linux.yml). Extract the artifact ZIP first. Run the following commands in the directory containing the packages.

- **Debian or Ubuntu** — install with `sudo apt install ./Mark3-*-linux-*.deb` and open Mark3 from the applications menu.
- **Portable** — run `tar -xzf Mark3-*-linux-x64.tar.gz`, enter the extracted directory and run `./mark3` as a regular user. This requires a desktop with Electron dependencies and support for unprivileged user namespaces. If the sandbox cannot start, use the Debian package on a supported distribution.

Updates are manual. Close Mark3 and install the new package or extract the new archive into a fresh directory. Linux packages are unsigned. The workflow includes SHA256SUMS for checking file integrity with `sha256sum -c SHA256SUMS`.

For optional exports, install Pandoc and Calibre with your distribution's package manager. Mark3 looks for an executable `pandoc/pandoc` beside `mark3` before searching absolute directories in `PATH`.

## Work with a folder of documents

| Task | Tools |
| --- | --- |
| Write and review | Tabs, live preview, syntax highlighting, Markdown linting, recovery drafts and external change checks |
| Check spelling offline | English (US and UK), Italian, French, German and Spanish dictionaries |
| Navigate a manual | Full-text search, outlines, backlinks and an interactive link graph |
| Illustrate a chapter | Mermaid diagrams, a visual equation editor and MathJax rendering |
| Compare revisions | File history, diffs and line attribution when Git is available on `PATH` |

## Export formats

| Output | Requirements |
| --- | --- |
| Markdown, HTML, offline site, PDF | Built in |
| Word (DOCX), EPUB 3, LaTeX | [Pandoc](https://pandoc.org/installing.html) |
| MOBI | Pandoc and [Calibre](https://calibre-ebook.com/download_windows) |

**Upgrading from 1.9.0?** Starting with 1.9.1, install Pandoc separately and restart Mark3. For portable use, put `pandoc.exe` in a folder named `pandoc` beside `Mark3.exe`. Mark3 checks that folder before standard Windows installations and `PATH`. Keep your copy when upgrading. Calibre provides `ebook-convert` for MOBI export.

## Optional AI and automation

Editing, spelling and full-text search work offline. Mark3 does not download models. Before using a network service, check which endpoint will receive your text. See the [privacy policy](PRIVACY.md) for data flows, retention and deletion.

- **Writing assistant.** Under **Settings → AI assistant**, choose Ollama, LM Studio, a local server, a private-network OpenAI-compatible endpoint, OpenAI or Claude. Choose a model or enter its ID. Cloud requests send the prompt and selected context to the provider and may incur charges.
- **API keys.** Choose **Save key** for encrypted storage in your system profile (requires a keyring on Linux). Keys are scoped to a service, profile and URL. You can replace or remove them. Unsaved keys last for the current session.
- **Repository chat.** Configure an embedding server separately under **Vector search**. Indexing sends passages to that server. Cloud chat requires a separate opt-in each time you open the panel. It can send up to five passages with file references and two previous exchanges.
- **MCP.** Open a library, start the local MCP server, copy its private configuration into a trusted client and call `mark3_status`. Keep the token secret. Stop the server to revoke access. Write access is optional.

## Interface language

Mark3 1.9.2 uses Italian when the preferred system language is Italian and English otherwise. In **Settings → Appearance and editor → Interface language**, select **Italiano**, **English** or **System language** and restart Mark3. This setting leaves document content and spelling preferences unchanged.

## Updates and signatures

On Windows, installed copies of 1.9.2 can check **Settings → Check for updates** using GitHub Releases or a folder you select. Startup checks are off by default. Save your changes before installing. If 1.9.0 or 1.9.1 reports HTTP 200 as an error, close Mark3 and run the [1.9.2 installer](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.2/Mark3-Setup-1.9.2.exe) without uninstalling first. For portable installations, extract the new ZIP manually.

Mark3 verifies the Ed25519 signature on the update manifest and the SHA-512 hash of the installer. Release 1.9.2 also includes detached `.sig` files for the EXE and ZIP. Windows may show an unknown publisher because this release does not have an Authenticode signature.

See [Code signing policy](CODE_SIGNING.md), [verify a download](#publishing-a-signed-release) and [uninstall or remove local data](PRIVACY.md#control-and-deletion).

## Build and test

On Windows or Linux x64, install Node.js 24 or later with npm. From the repository root, run these commands in your terminal.

```powershell
npm ci
npm test
npm start
```

| Command | Result |
| --- | --- |
| `npm run build` | Check TypeScript, compile Electron and bundle the React interface and offline assets |
| `npm run test:ui` | Run desktop UI tests with Playwright |
| `npm run acceptance` | Test the sample manual and export formats with Pandoc available |
| `npm run package:linux` | Create the portable Linux x64 archive in `release/` from Windows or Linux. Linux builds also create a `.deb` package. |
| `npm run package -- --preview` | Build unsigned Windows packages in `release\preview-<version>\` without using a release key |

The first packaging run downloads [pinned third-party materials](tools/third-party.json). The packager verifies their hashes on each run. See the [Windows workflow](.github/workflows/windows.yml) and [maintainer guide](docs/windows-release.md).

### Publishing a signed release

To verify the EXE or ZIP, download the matching `.sig` file into the same folder. From a trusted checkout after `npm run build`, run the command below with your download path. It prints `Signature OK` on success.

```powershell
node -e "const fs=require('node:fs'),f=process.argv[1];if(!require('node:crypto').verify(null,fs.readFileSync(f),require('./build/updates.js').publicKey,fs.readFileSync(f+'.sig')))throw Error('Invalid signature');console.log('Signature OK')" .\release\Mark3-Setup-1.9.2.exe
```

Maintainers should follow the [release checklist](docs/windows-release.md) before publishing any binaries.

## Documentation and license

The [architecture notes](docs/architettura.md), [Git history guide](docs/storico-git.md), [vector search guide](docs/mark3-1.6.0-ricerca.md) and [MCP guide](docs/mark3-1.4.0-mcp.md) are in Italian.

Mark3's original code is [MIT licensed](LICENSE). Third-party components retain their own licenses. Windows and Linux packages include `resources\LICENSE.txt`, `resources\NOTICES.txt` and `resources\third-party\README.txt`. See the [component guide](tools/THIRD-PARTY.txt).

