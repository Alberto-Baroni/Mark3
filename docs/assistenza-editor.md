# Assistenza alla scrittura · Mark3 1.2

I comandi si trovano nella sezione **Editor** della barra laterale destra. Se parti da Lettura, Mark3 apre il sorgente.

## Numeri di riga e navigazione

- **Numeri di riga** mostra o nasconde la numerazione in Modifica, Affianca e Live. Mark3 ricorda la preferenza nel profilo locale.
- **Ctrl+G** o un clic sulla posizione nella barra in basso apre **Vai alla riga**. Scrivi `25` per andare all'inizio della riga 25 oppure `25:8` per la colonna 8. Riga e colonna partono da 1. Premi Invio per confermare o Esc per annullare.
- La numerazione segue le righe del file. Una riga che va a capo sullo schermo mantiene il proprio numero. In Live i blocchi formattati possono rappresentare più righe. Vai alla riga rende modificabile il blocco di destinazione.

## Verifica Markdown

Apri **Verifica Markdown** con **Ctrl+Maiusc+M**. Il controllo si aggiorna durante le modifiche, anche senza salvare. Clicca su una segnalazione per raggiungere il punto interessato. Chiudi il pannello per interrompere la verifica.

Mark3 esegue in locale una selezione di regole markdownlint su titoli, liste, citazioni, enfasi, tabelle, testo alternativo, collegamenti e riferimenti. Controlla inoltre le possibili delimitazioni mancanti dei blocchi di codice con tre o più accenti gravi o tilde. Il testo che segue un'apertura senza chiusura potrebbe essere intenzionalmente codice.

Markdown accetta anche sintassi ambigua. Le segnalazioni includono avvisi di stile e non bloccano il salvataggio. Un risultato pulito indica che i controlli attivi non hanno rilevato problemi. Per i riferimenti tra file usa il grafo del repository. Per gli errori interni a formule e diagrammi consulta l'anteprima.

## Suggerimenti locali

Premi **Ctrl+Spazio** oppure scegli **Suggerimenti**. Su una riga vuota puoi digitare `/` e filtrare i modelli, per esempio `/tab` per una tabella. Seleziona una voce con le frecce e conferma con Invio o Tab. Nei modelli usa Tab e Maiusc+Tab per spostarti tra i campi. Esc chiude i suggerimenti.

| Categoria | Modelli |
| --- | --- |
| Struttura | `/titolo`, `/sezione`, `/indice`, `/yaml` |
| Testo | `/grassetto`, `/corsivo`, `/barrato`, `/citazione` |
| Collegamenti | `/link`, `/immagine`, `/nota` |
| Elenchi e tabelle | `/elenco`, `/numerato`, `/attività`, `/tabella` |
| Contenuti tecnici | `/codice`, `/mermaid`, `/formula` |

Dopo tre caratteri l'editor suggerisce parole già presenti nel documento. Dopo il delimitatore di apertura di un blocco di codice propone i linguaggi supportati. Scrivi `[[` per i documenti del repository e `#` dopo il nome del documento per i titoli. Il completamento funziona offline, senza generazione di frasi tramite IA.
