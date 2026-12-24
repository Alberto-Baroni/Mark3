# Mark3 1.3.1 · Immagini offline

Quando l’anteprima incontra un’immagine remota, mancante o fuori dalla cartella autorizzata, mostra il testo alternativo e il motivo. I normali casi di risorsa non disponibile vengono restituiti al renderer senza generare eccezioni Electron per ogni aggiornamento.

## Percorsi

- `![Logo](immagini/logo.png)` parte dalla cartella del documento.
- `![Logo](/immagini/logo.png)` parte dalla radice del repository. Se apri un singolo file, la radice coincide con la cartella del file.
- `![Foto](foto%20nuova.jpg?v=2)` legge il file locale `foto nuova.jpg`. Per un carattere letterale `#` nel nome usa `%23`.
- Sono accettate immagini locali PNG, JPEG, GIF, WebP e SVG fino a 20 MiB. Le immagini raster incorporate in Base64 si possono visualizzare senza file separati.

Per rendere disponibile un'immagine remota anche offline, salva una copia nel repository e usa **Immagine** per inserirla. Mark3 non scarica immagini da Internet. Apri l'intero repository se il documento usa file in una cartella superiore.

## Regressione

Dopo `npm run build`, esegui `node tests/images.cjs`. Lo stesso test accetta il percorso di Mark3.exe come argomento. Verifica le risorse visibili, gli avvisi, l'assenza di richieste HTTP e la mancata ripetizione dell'errore nel log durante una modifica.
