# Mark3 1.3.2 · Sezioni ridimensionabili

Apri **Cerca e sostituisci** con **Ctrl+F**. Trascina il bordo orizzontale sotto le opzioni verso il basso per vedere più righe oppure verso l’alto per lasciare più spazio al testo. Se il contenuto supera l'altezza del pannello puoi scorrerlo. La stessa operazione funziona per **Correttore** e **Verifica Markdown**.

Trascina in orizzontale i separatori verticali per modificare la larghezza dei pannelli **Repository** e **Struttura**, dividere lo spazio tra sorgente e anteprima in modalità **Affianca** oppure regolare la larghezza del codice nell’editor **Mermaid**.

Le dimensioni sono condivise tra i documenti e salvate nel profilo locale. I limiti si adattano alla finestra. Fai doppio clic su un separatore per ripristinare la dimensione automatica del relativo pannello.

## Tastiera

Raggiungi il separatore con **Tab** o **Maiusc+Tab**. Usa le frecce lungo l’asse di spostamento per muoverlo di 10 pixel. Tieni premuto **Maiusc** per spostarlo di 40 pixel. Premi **Invio** o **Home** per ripristinare la dimensione automatica.

## Test

Esegui `npm run test:resize` per verificare il trascinamento, i limiti, la tastiera e la persistenza in un profilo temporaneo di Electron. Per provare l'eseguibile Windows usa `node tests/resize.cjs release/win-unpacked/Mark3.exe`.
