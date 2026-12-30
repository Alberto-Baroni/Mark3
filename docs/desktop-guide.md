# Using the Italian interface

The packaged desktop interface currently uses Italian. The table maps the English names in the [README](../README.md) to their labels in Mark3.

| English | In the app |
| --- | --- |
| Open file / Open repository | Apri file / Apri repository |
| Read / Edit / Split / Live | Lettura / Modifica / Affianca / Live |
| Export | Esporta |
| Settings / AI assistant / Vector search | Impostazioni / Assistente IA / Ricerca vettoriale |
| Save key / Replace key / Remove key | Salva chiave / Sostituisci chiave / Rimuovi chiave |
| Load models | Carica modelli |
| Start MCP / Stop MCP | Avvia MCP / Arresta MCP |
| Help / Check for updates | Guida / Verifica aggiornamenti |

## Use OpenAI or Claude

1. Open **Impostazioni → Assistente IA** and select **OpenAI** or **Claude (Anthropic)**. Mark3 uses the provider’s fixed HTTPS endpoint.
2. Enter your API key. Choose **Salva chiave** to reuse it after restart. Mark3 stores it encrypted with Electron safeStorage (Windows DPAPI) in the user profile. Keys are separate for each service, profile and base URL. Use **Sostituisci chiave** or **Rimuovi chiave** to update or delete it. Unsaved keys last for the current session only.
3. Use the suggested model, enter a model ID or choose **Carica modelli** and select a model that supports [Chat Completions](https://developers.openai.com/api/docs/api-reference/chat/create) or [Claude Messages](https://platform.claude.com/docs/en/api/messages/create).

Generating sends the prompt and selected context to the provider and may incur API charges. Repository indexing and search continue to use the separately configured embedding server. To use the cloud assistant in repository chat, enable the checkbox in the repository search panel each time you open it. Chat sends the question, up to five source passages with file references and up to two past exchanges.

## Connect an MCP client

Open a library and choose **MCP → Avvia MCP**. Copy the private configuration into your client and call `mark3_status`. The local server can inspect the document graph, recent files in this library, formulas, multilingual spelling and vector index statistics. Write access also allows formula edits and changes to persistent reading preferences. See the [MCP guide](mark3-1.4.0-mcp.md) for permissions, tools and examples.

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

Rules under `.app` apply in both modes. Use `.app.dark` for dark mode overrides or `.app:not(.dark)` for light mode only. See [src/style.css](../src/style.css) for the full palette, including `--hover`, `--line` and `--muted`.

Keep the file self-contained. Mark3 rejects CSS containing `@import`, `url(` or `</style`, even in comments. If you see “Il tema deve essere autonomo”, remove those references and reload the file.

## Updates

Open **Guida → Verifica aggiornamenti**. Select **GitHub Releases** (public releases of `Alberto-Baroni/Mark3`) or **Scegli cartella…** for a local path, UNC share, or Teams/SharePoint library synchronized in File Explorer with OneDrive. A Teams web link is not a filesystem path. Each user selects their own local folder. **Verifica all’avvio** is optional and only checks metadata. **Verifica ora** checks immediately.

Choose **Scarica aggiornamento**, then **Installa e riavvia**. The second action is available on an installed Windows copy. Mark3 asks to save changes before starting NSIS in update mode. The ZIP is for manual deployment. Version 1.8 and earlier need a first manual upgrade with the matching `Aggiorna Mark3` command.

## Removing the application

See the [privacy policy](../PRIVACY.md#control-and-deletion) for uninstallation and profile cleanup.
