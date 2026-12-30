# Mark3 1.5.0 · Assistente IA per Markdown e Mermaid

L’assistente è facoltativo e funziona senza il server MCP. Il modello viene eseguito da un servizio compatibile con le API OpenAI sulla macchina locale o su un server della rete privata. Mark3 non scarica modelli.

## Configurazione

Apri **Impostazioni → Assistente IA** e scegli il profilo. La configurazione vale per la generazione di testo, le correzioni e **Mermaid → Genera con IA**. Puoi impostarla anche senza un documento aperto.

| Profilo | URL base di esempio |
| --- | --- |
| Ollama | `http://127.0.0.1:11434/v1` |
| LM Studio | `http://127.0.0.1:1234/v1` |
| Custom OpenAI API | `http://192.168.1.50:8000/v1` |
| Altro server locale | `http://127.0.0.1:8080/v1` |

Per Custom OpenAI API sostituisci l’esempio con l’IP privato o il nome host, la porta e il percorso effettivi. Puoi compilare indirizzo e ID modello anche a macchina spenta. Non includere `/models` o `/chat/completions` nell’URL base. I profili conservano separatamente l’indirizzo e il modello. Se il server richiede un token Bearer, inseriscilo nel campo **Chiave API** senza il prefisso Bearer. Premi **Salva chiave** per conservarlo cifrato sul PC. Puoi sostituirlo o rimuoverlo dallo stesso profilo.

Premi **Carica modelli** e scegli un modello di generazione, oppure digita l’ID a mano se il server non espone l’elenco. Il collaudo con Ollama è stato eseguito con `qwen2.5-coder:3b`. Il tempo massimo per l’elenco è 10 secondi e per la generazione 3 minuti. **Interrompi** annulla l’attesa del client. Il server può continuare l’elaborazione.

## Scrivere e revisionare

1. Posiziona il cursore oppure seleziona il testo.
2. Scegli **Assistente IA → Testo Markdown**. Per impostazione iniziale viene inviato solo il prompt. Scegli **Selezione** o **Documento intero** per fornire quel contesto.
3. Scrivi, ad esempio, «Trasforma il passaggio in una procedura numerata mantenendo i nomi dei comandi». Premi **Genera**.
4. Modifica la proposta a sinistra e controlla la resa a destra. Trascina il separatore per regolare le dimensioni. Conferma l’inserimento o la sostituzione. In modalità Lettura il testo viene aggiunto in fondo.

Con **F7** scegli una segnalazione di Hunspell o LanguageTool e premi **Suggerisci correzione con IA**. Mark3 prepara il prompt e include le righe interessate. **Verifica Markdown → Correggi con IA** include anche una riga di contesto prima e dopo, quando presenti. Confronta il passaggio originale con la proposta prima di premere **Applica correzione**. Puoi modificare la proposta e annullare con **Ctrl+Z**. Salva il documento con **Ctrl+S**.

## Creare e correggere diagrammi

- Per un nuovo diagramma scegli **Assistente IA → Diagramma Mermaid** oppure **Mermaid → Genera con IA**. Seleziona un tipo specifico o lascia il tipo automatico.
- Per aggiornare un diagramma scegli il blocco nell’editor Mermaid, premi **Genera con IA** e seleziona **Diagramma attuale** come contesto.
- Per correggere un errore segnalato dall’editor Mermaid premi **Correggi con IA**. Il pannello predispone il codice attuale e il messaggio del parser. Se una proposta non è valida, modificala a mano o usa **Correggi bozza con IA**, che invia al modello la bozza e l’errore.
- L’inserimento di un diagramma è abilitato dopo il rendering riuscito. Dall’editor dedicato usa **Usa nell’editor Mermaid**, controlla il codice e conferma con **Inserisci diagramma** o **Aggiorna diagramma**.

Esempio di prompt per un diagramma di sequenza

> Mostra utente, applicazione e archivio. L’utente apre il documento, modifica il testo e salva. Se la revisione è cambiata, l’applicazione chiede di risolvere il conflitto.

## Rete e limiti

Il processo principale usa GET per l’elenco dei modelli e POST Chat Completions per generare il testo, con risposta JSON senza streaming. I profili locali accettano solo loopback. Custom OpenAI API richiede un indirizzo privato IPv4 o IPv6 ULA. I reindirizzamenti vengono rifiutati. Usa HTTPS con certificato attendibile per Custom OpenAI API, soprattutto in presenza di chiavi. Il server configurato riceve il prompt e il contesto scelto. Per restare offline verifica che anche il servizio esegua il modello localmente.

Il contesto è limitato a 100.000 caratteri e la risposta a 4 MiB. Il limite effettivo del modello può essere inferiore. Verifica sempre le proposte. L’anteprima Mermaid controlla il rendering, mentre la correttezza dei contenuti richiede una revisione.

Riferimenti per i server compatibili sono disponibili nelle guide di [Ollama](https://docs.ollama.com/api/openai-compatibility) e [LM Studio](https://lmstudio.ai/docs/developer/openai-compat).

## Test

`npm run test:ai` avvia Electron con un profilo temporaneo e un server di prova locale. Per includere Ollama, imposta la variabile d’ambiente `MARK3_OLLAMA` all’ID di un modello locale installato. Il test usa un prompt sintetico.
