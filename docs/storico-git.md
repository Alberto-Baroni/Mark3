# Storico Git di un documento

Apri un file Markdown salvato in un repository Git. Puoi usare **Apri file**, aprire la cartella principale o una sottocartella. Serve Git nel PATH. Il repository può essere interamente locale.

Seleziona **Storico file** nel pannello destro oppure nel menu **Git**.

## Storico

L'elenco a sinistra mostra i commit del ramo corrente che riguardano il documento. Filtra per autore, messaggio, percorso o hash. Se Git riconosce una rinomina, Mark3 usa il percorso dell'epoca. Scegli un commit per leggere il sorgente. **Aggiorna storico** rilegge le revisioni dopo operazioni Git esterne.

## Blame

Per ogni riga trovi autore, data e hash del commit che l'ha modificata per ultimo. Passa il puntatore sull'autore per leggere il messaggio. Cliccando sul nome puoi consultare il relativo commit quando presente nello storico. Le righe ancora da registrare sono indicate come **Modifica locale**.

## Confronta

Scegli una revisione a sinistra e una a destra, anche non consecutive. **Editor** comprende il testo in memoria, incluse le modifiche non salvate. Se il file su disco cambia esternamente, riaprilo per aggiornare la copia dell'editor. Le righe rimosse sono rosse e le aggiunte verdi. Usa **Solo modifiche** per nascondere le righe identiche e **⇄** per invertire le versioni.

La consultazione non richiede checkout, commit, staging, push o pull. L'indice Git non è una versione selezionabile separatamente. La cronologia disponibile dipende dai commit presenti localmente e dal rilevamento delle rinomine di Git. In un clone parziale alcuni oggetti possono mancare. Il confronto ignora le differenze di BOM e terminatori CRLF/LF. Per evitare blocchi su file molto grandi, Mark3 limita ogni comando a 30 secondi e 32 MiB di output e il calcolo delle differenze a circa 1,5 secondi.
