# Mark3 1.6.0 · Ricerca vettoriale e chat sul repository

## Prima ricerca

1. Apri un repository e salva le modifiche ai documenti Markdown.
2. Apri **Impostazioni → Ricerca vettoriale**. Seleziona il profilo e verifica l’indirizzo del server prima di indicizzare.
3. Per Ollama locale usa `http://127.0.0.1:11434/v1`. Il modello proposto è `qwen3-embedding:0.6b`. Il server deve essere avviato e il modello già disponibile. **Carica modelli** legge l’elenco dal server. Nel campo **Modello embedding** scegli un modello che supporti `POST /v1/embeddings` con un elenco di testi.
4. Chiudi le impostazioni e apri **Ricerca vettoriale** nella barra laterale. Usa **Indicizza documento** per il solo file attivo oppure **Aggiorna repository** per tutti i documenti del catalogo. Il contatore mostra file, passaggi e dimensioni dei vettori.
5. Scrivi una domanda e premi **Cerca**. Ad esempio, «Come rientro nel mio profilo?» può trovare una sezione sul recupero della password. Seleziona il nome del file per aprire il passaggio nell’editor.

La ricerca mostra fino a dieci passaggi, con percorso, righe ed estratto. Il coseno misura la somiglianza tra i vettori della domanda e del passaggio. Un valore più alto indica maggiore somiglianza. Anche il primo risultato può essere poco pertinente se il repository non tratta l’argomento.

## Aggiornamenti

L’indicizzazione è manuale e usa le versioni salvate su disco. Dopo una modifica, salva e ripeti **Aggiorna repository**. Mark3 confronta gli hash dei contenuti, riutilizza i vettori invariati ed esclude dalla ricerca i file ancora da aggiornare. Se aggiungi file fuori da Mark3, verifica che compaiano nel catalogo prima di aggiornare i vettori.

**Interrompi** conserva i documenti già completati. **Elimina indice** rimuove i vettori della libreria e della configurazione correnti, lasciando intatti i documenti. Se sostituisci un modello mantenendo lo stesso identificativo e indirizzo, elimina e ricrea l’indice.

## Chat facoltativa

Per ottenere una risposta discorsiva scegli in **Impostazioni → Ricerca vettoriale → Modello chat** un modello conversazionale sullo stesso server, quindi usa **Chiedi alla chat**. Il modello riceve la domanda, fino a cinque passaggi con riferimenti e parte degli ultimi due scambi con lo stesso modello sullo stesso server. Le domande brevi possono usare anche la domanda precedente per la ricerca.

I riferimenti numerati aprono le fonti. Un numero fuori elenco viene segnalato come fonte non valida. Controlla il testo originale prima di usare la risposta. **Svuota cronologia** rimuove le conversazioni dalla vista e dalla memoria della sessione.

## Dati e rete

Mark3 mantiene `vectors.sqlite` nel profilo utente di Electron, fuori dal repository. Il database contiene percorsi relativi, hash, posizioni e vettori. Trattalo come dato riservato. Il testo dei passaggi viene riletto dai file. Gli indici sono separati per libreria, profilo, indirizzo e modello di embedding.

Durante l’indicizzazione il server riceve percorso relativo, titolo e testo dei passaggi nuovi o modificati. **Cerca** invia solo la domanda al modello di embedding e confronta i vettori localmente. Con Ollama e modelli locali puoi lavorare offline. Per la rete privata configura il profilo Custom OpenAI API con l’URL base del servizio compatibile OpenAI, inclusa la porta e l’eventuale percorso `/v1`. Usa un server fidato e preferisci HTTPS. Premi **Salva chiave** per conservarla cifrata nel profilo utente.
