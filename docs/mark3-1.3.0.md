# Mark3 1.3.0 · Scrittura e diagrammi offline

## Ortografia

Apri un documento e premi **F7** o scegli **Correttore**. In modalità Lettura il comando apre il sorgente. Hunspell controlla il testo durante la scrittura anche quando chiudi il pannello. Togli la spunta a **Hunspell** per sospendere il controllo.

- Fai clic destro su una parola sottolineata in rosso. Scegli un suggerimento per sostituirla. Puoi annullare con **Ctrl+Z**.
- Usa le frecce nel pannello per scorrere le segnalazioni. Premi il pulsante con il numero di riga per selezionare il testo.
- **Ignora** nasconde la singola occorrenza fino alla prossima modifica. **Ignora tutte** vale per la sessione di modifica del documento.
- **+ Personale** riconosce la parola in tutti i documenti della lingua attiva. **+ Repository** la riconosce solo nella cartella aperta. I dizionari aggiuntivi restano nel profilo locale di Mark3 e non vengono pubblicati da Git.

Sono inclusi italiano, inglese statunitense e britannico, francese, tedesco e spagnolo. Per impostare il valore predefinito della cartella scegli la lingua e premi **Usa per repository**. La scelta esplicita sul documento ha la precedenza. In modalità **Auto**, Mark3 legge prima il campo YAML `lang` o `language`, poi la preferenza del repository e infine usa l’italiano.

```yaml
---
lang: en-GB
---
```

I filtri escludono blocchi di codice e Mermaid, codice in linea, formule comuni, URL, destinazioni dei collegamenti e metadati YAML. Costrutti annidati o incompleti possono ancora produrre segnalazioni.

## Grammatica facoltativa

1. Verifica che il comando `java -version` sia disponibile. La versione collaudata è Java 17.
2. Estrai l’intero archivio LanguageTool 6.6 in una posizione stabile sul disco locale. Conserva le sottocartelle accanto ai file JAR.
3. Premi **F7 → Configura LanguageTool** e seleziona `LanguageTool-6.6/languagetool-commandline.jar` da una distribuzione attendibile.
4. Con il controllo attivo, premi **Verifica grammatica**. Prova con “Questa è una una prova.” e scegli “una” per correggere la ripetizione.
5. Le segnalazioni blu si riferiscono alla versione del testo analizzata. Ripeti la verifica dopo le modifiche. **Disattiva LanguageTool** rimuove il collegamento al JAR.

Mark3 avvia Java su richiesta e passa il testo filtrato tramite ingresso standard. Non richiede server, account o connessione. Ogni verifica accetta fino a 200.000 caratteri e dura al massimo 90 secondi. Le regole disponibili dipendono dalla lingua. I comandi Git espliciti che comunicano con repository remoti restano indipendenti dal correttore.

## Editor Mermaid

Premi **Mermaid** nella barra del documento. Per modificare uno schema esistente, porta il cursore nel blocco oppure sceglilo per numero di riga nell’elenco. L’editor gestisce blocchi al livello principale. Per quelli annidati in liste o citazioni usa il sorgente Markdown.

Scegli un modello tra flusso, sequenza, classi, stati, entità e relazioni, Gantt e mappa mentale. Nel riquadro a sinistra scrivi solo il codice del diagramma.

```mermaid
flowchart LR
  A[Bozza] --> B{Approvata?}
  B -->|Sì| C[Pubblicazione]
  B -->|No| A
```

L’anteprima si aggiorna durante la digitazione. Correggi gli eventuali errori prima di applicare il diagramma. Puoi ingrandire la vista, esportare SVG o PNG, oppure scegliere **Inserisci diagramma** o **Aggiorna diagramma**. Il nuovo blocco va al cursore, dopo un eventuale blocco di codice o a fine documento in Lettura. Salva il documento con **Ctrl+S**.

## Verifica tecnica

- `npm test` compila e avvia i test unitari.
- `npm run test:proof` avvia Electron con un profilo temporaneo. Per includere la prova grammaticale, imposta `MARK3_LT` al percorso del JAR o estrai la distribuzione in `release/LanguageTool-6.6`.
- `node tests/proof.cjs release/win-unpacked/Mark3.exe` verifica il pacchetto Windows. Il worker Hunspell e i file dei dizionari sono in `resources`, fuori dall’archivio ASAR.
- Per lo sviluppo, il pacchetto Hunspell dichiara Node 24 o superiore. Per l’utilizzo di Mark3 Windows non serve installare Node.
