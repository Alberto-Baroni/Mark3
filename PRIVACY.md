# Privacy policy

This policy covers the Mark3 desktop app for Windows and Linux. Mark3 is maintained by [Alberto Baroni](https://github.com/alkaloon). You can edit local documents without creating an account or connecting to a model provider. Mark3 has no analytics, advertising SDK or automatic crash reporting to the project maintainers.

## What stays on your computer

- Documents, images and exports go to the locations you choose. A shared drive, backup tool or sync service may copy them elsewhere. Mark3 reads local Git history for comparison and attribution. History can contain author names and email addresses.
- Mark3 keeps preferences, recent paths, recovery drafts, theme data, service addresses, model names, update preferences and downloaded updates in its Electron user profile, normally `%APPDATA%\Mark3` on Windows or `$XDG_CONFIG_HOME/Mark3` (default `~/.config/Mark3`) on Linux. A portable copy also uses a local user profile. The full-text search index is in memory.
- Optional vector indexing stores file identifiers, content hashes, text positions, vectors, model and repository labels and usage information in a local SQLite database. Treat vectors as sensitive. Automatic cleanup targets inactive indexes, by default after 90 days or when the cache exceeds 500 MB. The active index is protected. Manage these settings under **Impostazioni → Archiviazione**.
- A key entered in the model settings stays in memory unless you choose **Salva chiave**. Saved keys are encrypted with Electron safeStorage using Windows account protection or a Linux keyring (saving is disabled with the basic_text backend) and scoped to the service, profile and API URL. This does not isolate a key from other software running as you. Keep credentials out of URLs. Other profile data, including drafts, is not encrypted by Mark3.
- Hunspell operates locally. When selected, the external programs Git, LanguageTool, Pandoc and Calibre run on your computer and may receive file paths, text or temporary documents. Use trusted versions. Export operations can create temporary files.

## When information leaves your computer

| When you choose to… | Information and destination |
| --- | --- |
| Load models or use the assistant | Mark3 sends model requests directly to your selected endpoint. Requests may include the API key, model identifier, prompt, instructions, selected text or entire document. Repair requests may include diagram source and parser errors. Cloud choices are OpenAI and Anthropic. A local or private server may itself forward requests. HTTP on private networks does not encrypt traffic. |
| Index a repository, search or use repository chat | The selected embedding service receives passages and search queries. Chat sends the question, up to five passages with source references and up to two prior exchanges to the configured chat model. Sending passages to the cloud assistant requires opting in when opening the search panel. |
| Start MCP | A token-protected server listens on the loopback interface. An authorized client may access document contents, drafts and metadata and, if enabled, make changes. The client may send information to other services. Copying the connection configuration places a live token on the clipboard, potentially including clipboard history or sync. Stop MCP to revoke it. |
| Check for or download updates (Windows) | Mark3 reads the selected folder or contacts GitHub Releases and its download infrastructure. The startup check is off by default. Change the source or disable **Verifica all’avvio** under **Guida → Verifica aggiornamenti**. Network requests expose connection data such as your IP address. Folder access may involve your organization's storage provider. |

The project does not operate a relay for these requests. Each provider controls its own processing and retention. Consult [OpenAI privacy](https://openai.com/policies/privacy-policy/) and [API data controls](https://platform.openai.com/docs/guides/your-data), [Anthropic privacy](https://www.anthropic.com/legal/privacy) and [commercial data retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [GitHub privacy](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), [Microsoft privacy](https://www.microsoft.com/privacy/privacystatement) for Windows or OneDrive, and the policies of your chosen servers and MCP clients.

## Control and deletion

Remove recent entries from **Recenti**, clear indexes from vector search or storage settings, and use **Rimuovi chiave** at the original service and URL. Revoke a key with its provider if you need to invalidate it. Removing local data cannot delete information already held by another service.

On Linux, remove the Debian package with `sudo apt remove mark3`. Uninstall via Windows **Settings → Apps → Installed apps → Mark3 → Uninstall**. For a portable copy, close the app and remove the extracted application folder after moving any personal files out of it. Uninstallation preserves the profile. To remove it, save your work, back up any recovery drafts you need, close Mark3 and remove only the Mark3 profile folder. This also removes preferences and locally stored keys. Documents and exports stored elsewhere remain.

## Project contact

For general questions, use [Mark3 issues](https://github.com/Alberto-Baroni/Mark3/issues). Issues and attachments may become public. Do not post personal data, private files, credentials or MCP configurations. Contact the relevant provider directly for requests about data it holds.
