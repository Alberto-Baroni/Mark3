# Mark3 · Collegare un agente MCP

Il server è integrato in Mark3. Al primo avvio è spento. Serve un client MCP locale che supporti Streamable HTTP e l’intestazione Authorization. La versione Windows include il server e non richiede un’installazione separata di Node.

## Collegamento rapido

1. Apri **il repository da condividere** oppure un singolo file Markdown. Le bozze prive di un percorso nella libreria non sono visibili.
2. Premi **MCP** nella barra superiore. Lascia disattivata la scrittura per una prima prova.
3. Premi **Avvia MCP**. Il pannello mostra l’indirizzo locale della sessione.
4. Per Codex, premi **Copia per Codex** e incolla il blocco TOML nella configurazione privata dell’utente, sostituendo l’eventuale blocco `[mcp_servers.mark3]` precedente. Per altri client, **Copia JSON** produce una voce sotto `mcpServers.mark3`. Unisci la voce alle altre configurazioni senza sovrascriverle. Alcuni client usano nomi diversi per le proprietà.
5. Ricarica la configurazione del client e lascia aperto Mark3. Puoi chiudere il pannello MCP. Verifica la connessione chiedendo all’agente di chiamare `mark3_status` e indicare il documento attivo.

La configurazione copiata contiene un **token riservato**. Non salvarla nel repository, nei log o in una conversazione. Il pulsante nella barra mostra la modalità attiva. **Arresta MCP** revoca l’accesso. L’apertura di un’altra libreria, il ricaricamento dell'interfaccia o la chiusura di Mark3 terminano la sessione. A ogni nuovo avvio ricopia indirizzo e token. Per cambiare permessi arresta il server e avvialo di nuovo.

Il server ascolta soltanto su `127.0.0.1` con una porta assegnata dal sistema. Accetta POST JSON su `/mcp`, verifica Host e token e rifiuta richieste con Origin, comprese quelle provenienti da pagine web. L’agente deve girare sulla stessa macchina. Se usa un modello remoto, il suo client può trasmettere il testo al fornitore. Per lavorare interamente offline usa un agente con modello locale.

## Strumenti

| Strumento | Comportamento |
| --- | --- |
| `mark3_status` | Restituisce la libreria, le schede aperte, il documento attivo, la selezione principale, la revisione e lo stato delle modifiche. |
| `mark3_list` | Elenca gli ID relativi con `offset` e `limit` fino a 200. Il filtro facoltativo `query` cerca nell’indice salvato, anche con `tag:` e `path:`. |
| `mark3_links` | Restituisce titoli, riferimenti entranti, uscenti e interrotti per un ID indicizzato. |
| `mark3_read` | Legge il testo di una scheda, incluse le modifiche locali, oppure il file su disco. Segui `nextOffset` finché è nullo. Il limite per pagina è 100.000 unità UTF-16. |
| `mark3_open` | Apre una scheda o la porta in primo piano. Accetta le modalità `read`, `edit`, `split` e `live`. |
| `mark3_create` | Solo in scrittura su un repository. Crea subito su disco e apre un file .md o .markdown in una cartella esistente. Rifiuta file esistenti, percorsi esterni e cartelle nascoste. |
| `mark3_edit` | Solo in scrittura. Modifica il testo di una scheda aperta. È possibile annullare con Ctrl+Z. |
| `mark3_save` | Solo in scrittura. Salva l’intera scheda, incluse eventuali modifiche dell’utente, con controllo dei conflitti sul disco. |
| `mark3_graph` | Elenca i documenti indicizzati con conteggi dei link entranti, uscenti e interrotti. Usa `query` per cercare nel percorso e `filter` con `isolated` o `broken`. Per i singoli collegamenti usa `mark3_links`. |
| `mark3_recent` | Elenca solo gli ID dei file recenti della libreria attiva, dal più recente. Esclude percorsi assoluti e altri repository. |
| `mark3_spell` | Controlla su richiesta il testo di `id` con Hunspell, anche nelle bozze. Rispetta lingue, dizionari personali e preferenza sulle sigle. Non avvia LanguageTool. |
| `mark3_formulas` | Cerca le formule in `id`, anche nelle bozze. Restituisce riga, LaTeX, modalità e intervallo comprensivo dei delimitatori. |
| `mark3_formula` | Solo in scrittura. Usa gli stessi campi di `mark3_edit` con LaTeX senza delimitatori in `text` (massimo 10.000 unità UTF-16). Imposta `display: true` per un blocco. Verifica con MathJax e lascia la modifica da salvare. |
| `mark3_reading` | Solo in scrittura. Aggiorna una o più preferenze persistenti per tutti i documenti. Accetta `width` (`standard`, `wide`, `full`), `zoom` (50–200, passi di 5) e `font` (12–32 px). |
| `mark3_vector_status` | Riporta file, frammenti e dimensioni dell’indice del profilo corrente senza chiamare il modello. |

`mark3_status` mostra anche le preferenze di lettura, lo stato del tema e i tipi di profilo IA e vettoriale. Non restituisce CSS, indirizzi dei servizi o chiavi.

Grafo, formule e ortografia restituiscono `items`, `total` e `nextOffset`. Passa `nextOffset` come `offset` fino a quando vale `null`. Il parametro `limit` conta gli elementi (50 di default, massimo 200).

### Esempi di richieste all’agente

- «Cerca i file con tag architettura e segnala i collegamenti interrotti senza modificare i file.»
- «Apri README.md in modalità affiancata. Aggiungi un diagramma Mermaid alla sezione Flusso e lascia la modifica da revisionare senza salvare.»
- «Crea Note/Riepilogo.md con un indice dei documenti, se la cartella Note esiste.»

### Modifica controllata

Usa gli ID restituiti da Mark3. Apri il documento, leggi la revisione con `mark3_read` e passa a `mark3_edit` i campi `id`, `revision`, `from`, `to` e `text`. Le posizioni iniziano da zero, usano unità UTF-16 e terminatori LF. L’intervallo include `from` ed esclude `to`. Posizioni uguali inseriscono del testo. Il limite per il testo inserito o creato è 200.000 unità UTF-16.

Usa la nuova revisione per ogni operazione successiva, anche per `mark3_save`. Se la revisione è superata rileggi il documento e ricalcola l’intervento. In caso di timeout verifica il risultato prima di riprovare. Le richieste vanno inviate una alla volta. Se Mark3 è occupato, chiudi eventuali finestre modali e riprova. Non sono disponibili comandi per eliminare file, eseguire shell o gestire Git.

## Collaudo

`npm run test:mcp` compila e avvia l’app con profilo e repository temporanei. Per la versione distribuita usa `node tests/mcp.cjs release/win-unpacked/Mark3.exe`. Il test usa il client dell’SDK MCP e intercetta gli appunti nel processo di prova per non sovrascrivere quelli dell’utente.

Riferimenti per la configurazione del client e il trasporto HTTP sono disponibili nella [guida MCP di Codex](https://developers.openai.com/codex/mcp/) e nelle [specifiche MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports).
