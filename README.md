# Mark3

[![Mark3 — Offline Markdown editor for Windows and Linux](.github/social-preview.png)](https://github.com/Alberto-Baroni/Mark3/releases/latest)

[![Windows build](https://github.com/Alberto-Baroni/Mark3/actions/workflows/windows.yml/badge.svg?branch=main)](https://github.com/Alberto-Baroni/Mark3/actions/workflows/windows.yml)
[![Linux x64 build](https://github.com/Alberto-Baroni/Mark3/actions/workflows/linux.yml/badge.svg?branch=main)](https://github.com/Alberto-Baroni/Mark3/actions/workflows/linux.yml)

Mark3 is an offline Markdown editor for Windows and Linux. Open a file or a folder of linked chapters, edit diagrams and equations, then publish the whole manual as a PDF or a browsable offline site. Your documents stay in ordinary UTF-8 `.md` and `.markdown` files.

## Download Mark3 1.9.5

| System | Install | Portable |
| --- | --- | --- |
| Windows x64 | [Setup EXE](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.5/Mark3-Setup-1.9.5.exe) | [ZIP](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.5/Mark3-1.9.5-win.zip) |
| Linux x64 | [Debian / Ubuntu DEB](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.5/Mark3-1.9.5-linux-amd64.deb) | [tar.gz](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.5/Mark3-1.9.5-linux-x64.tar.gz) |

[Release notes in English and Italian](docs/mark3-1.9.5.md) · [Verify downloads](#verify-downloads) · [All releases](https://github.com/Alberto-Baroni/Mark3/releases) · [Privacy policy](PRIVACY.md) · [MIT license](LICENSE)

## Install and try it

The packaged editor works without an account, Node.js or a web server.

### Windows x64

Run the installer for a per-user installation. For portable use, extract the ZIP to a writable folder and run `Mark3.exe`. Keep the extracted files together.

On the last installer page, select **Set Mark3 as default for .md files** and click **Finish**. In Windows Settings, select `.md` and confirm **Mark3**. If the general **Default apps** page opens, search for `.md` first. Leave the box unchecked to keep your current default.

You can also right-click a `.md` file, select **Open with → Choose another app**, select **Mark3** and choose **Always**. For the portable build, browse to `Mark3.exe`. Repeat for `.markdown` if desired.

### Linux x64

Run the commands for your package from the download directory.

**Debian or Ubuntu** — install the package, then open Mark3 from the applications menu.

```sh
sudo apt install ./Mark3-1.9.5-linux-amd64.deb
```

**Portable Linux** — extract the archive and launch Mark3 as a regular user.

```sh
tar -xzf Mark3-1.9.5-linux-x64.tar.gz
cd Mark3-1.9.5-linux-x64
./mark3
```

The portable build requires a desktop with Electron dependencies and support for unprivileged user namespaces. If the sandbox cannot start on Debian or Ubuntu, use the DEB package.

### Open a file or folder

To open a single document, choose **Open file** (Ctrl+O), drop one `.md` or `.markdown` file onto the window, or use **Open with** and select Mark3. You can also pass a file path on the command line, for example `Mark3.exe "My notes.md"` or `mark3 "My notes.md"`. An existing window handles the request.

### Try the sample manual

1. Copy the bundled `resources/examples` folder somewhere writable. Choose **Open repository** and select the copied folder to explore the [sample manual](examples/README.md). Any folder of Markdown files works. Git is optional.
2. Switch between **Read**, **Edit**, **Split** and **Live** views. Follow a link to another chapter, double-click an equation or edit a Mermaid diagram.
3. Choose **Export** and select the current document or the whole repository. PDF and offline site exports work without additional tools.

The interface is available in English and Italian. This guide uses English labels. See the [menu reference and theme example](docs/desktop-guide.md) for the corresponding controls. Creating new files requires a filesystem that supports hard links, such as NTFS or ext4.

## Work with a folder of documents

Choose **Open repository** (Ctrl+Shift+O), drop a folder onto Mark3 or pass its path on the command line. The sidebar expands nested folders automatically. Filter by path to find a document. The scan includes local Markdown files even when their names start with a dot or their paths match `.gitignore` rules. It skips symbolic links, `.git` and `node_modules`.

Git-ignored folders and files appear in a muted color. New, untracked files appear in green. Tracked files with uncommitted changes appear in amber, including staged changes. Each file has its own status even inside an ignored folder. Hover over a name to check its status.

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
| MOBI | Pandoc and [Calibre](https://calibre-ebook.com/download) |

Install Pandoc separately and restart Mark3. For portable use, place `pandoc/pandoc.exe` beside `Mark3.exe` on Windows or an executable `pandoc/pandoc` beside `mark3` on Linux. Mark3 checks this folder before searching `PATH`. Calibre provides `ebook-convert` for MOBI export.

## Optional AI and automation

Editing, spelling and full-text search work offline. Mark3 does not download models. Before using a network service, check which endpoint will receive your text. See the [privacy policy](PRIVACY.md) for data flows, retention and deletion.

- **Writing assistant.** Under **Settings → AI assistant**, choose Ollama, LM Studio, a local server, a private-network OpenAI-compatible endpoint, OpenAI or Claude. Choose a model or enter its ID. Cloud requests send the prompt and selected context to the provider and may incur charges.
- **API keys.** Choose **Save key** for encrypted storage in your system profile (requires a keyring on Linux). Keys are scoped to a service, profile and URL. You can replace or remove them. Unsaved keys last for the current session.
- **Repository chat.** Configure an embedding server separately under **Vector search**. Indexing sends passages to that server. Cloud chat requires a separate opt-in each time you open the panel. It can send up to five passages with file references and two previous exchanges.
- **MCP.** Open a library, start the local MCP server, copy its private configuration into a trusted client and call `mark3_status`. Keep the token secret. Stop the server to revoke access. Write access is optional.

## Interface language

Mark3 uses Italian when the preferred system language is Italian and English otherwise. In **Settings → Appearance and editor → Interface language**, select **Italiano**, **English** or **System language** and restart Mark3. This setting leaves document content and spelling preferences unchanged.

## Updates and signatures

Save your work and close Mark3 before replacing an installation.

- **Windows installer** — in **Settings → Check for updates**, choose GitHub Releases or a local folder. Startup checks are off by default. Mark3 verifies the Ed25519 signature on the update manifest and the SHA-512 hash of the installer. If 1.9.0 or 1.9.1 reports HTTP 200 as an error, run the [1.9.5 installer](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.5/Mark3-Setup-1.9.5.exe) without uninstalling first.
- **Debian or Ubuntu** — download the new DEB and install it with `sudo apt install ./<filename>`, replacing `<filename>` with the downloaded file name.
- **Portable Windows and Linux** — extract the new archive into a fresh folder. Linux updates are manual.

See the [code signing policy](CODE_SIGNING.md) and [instructions for removing local data](PRIVACY.md#control-and-deletion).

### Verify downloads

**Windows** — download the matching [installer signature](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.5/Mark3-Setup-1.9.5.exe.sig) or [ZIP signature](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.5/Mark3-1.9.5-win.zip.sig) and keep it beside the package. Follow the [Ed25519 verification steps](#publishing-a-signed-release) below. Windows may show an unknown publisher because the 1.9.5 installer has no Authenticode signature.

**Linux** — download [SHA256SUMS](https://github.com/Alberto-Baroni/Mark3/releases/download/1.9.5/SHA256SUMS) into the same directory as your package. Run the following command there and confirm that the file you downloaded is listed with `OK`. The command skips the other package if it is absent.

```sh
sha256sum --check --ignore-missing SHA256SUMS
```

The Linux packages are unsigned. The checksums let you compare your files with the release downloads.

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
| `npm run test:open` | Test file and folder opening, nested paths, drag and drop and unsaved changes |
| `npm run acceptance` | Test the sample manual and export formats with Pandoc available |
| `npm run package:linux` | Create the portable Linux x64 archive in `release/` from Windows or Linux. Linux builds also create a `.deb` package. |
| `npm run package -- --preview` | On Windows, build unsigned packages in `release\preview-<version>\` without using a release key |

The first packaging run downloads [pinned third-party materials](tools/third-party.json). The packager verifies their hashes on each run. See the [Windows workflow](.github/workflows/windows.yml), [Linux workflow](.github/workflows/linux.yml) and [maintainer guide](docs/windows-release.md).

### Publishing a signed release

To verify the EXE or ZIP, download the matching `.sig` file into the same folder. From a trusted checkout after `npm ci` and `npm run build`, run the command below with your download path. It prints `Signature OK` on success.

```powershell
node -e "const fs=require('node:fs'),f=process.argv[1];if(!require('node:crypto').verify(null,fs.readFileSync(f),require('./build/updates.js').publicKey,fs.readFileSync(f+'.sig')))throw Error('Invalid signature');console.log('Signature OK')" .\release\1.9.5\Mark3-Setup-1.9.5.exe
```

Maintainers should follow the [release checklist](docs/windows-release.md) before publishing any binaries.

## Documentation and license

The [architecture notes](docs/architettura.md), [Git history guide](docs/storico-git.md), [vector search guide](docs/mark3-1.6.0-ricerca.md) and [MCP guide](docs/mark3-1.4.0-mcp.md) are in Italian.

Mark3's original code is [MIT licensed](LICENSE). Third-party components retain their own licenses. Windows and Linux packages include `resources\LICENSE.txt`, `resources\NOTICES.txt` and `resources\third-party\README.txt`. See the [component guide](tools/THIRD-PARTY.txt).
