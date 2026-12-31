# Architettura software

[Requisiti](requisiti.md) · [Roadmap](roadmap.md)

## Componenti della 1.0

| Modulo | Responsabilità |
| --- | --- |
| desktop/main.ts | Ciclo di vita di Electron, finestra, dialoghi nativi e repository della sessione. |
| desktop/repository.ts | Scansione asincrona, elenco dei percorsi ammessi e lettura UTF-8. |
| desktop/preload.ts | Ponte IPC tipizzato per apertura, salvataggio, bozze e chiusura. |
| desktop/storage.ts | Codifica UTF-8, confronto dei byte, scrittura tramite temporaneo e coda delle bozze. |
| src/editor.ts | Una vista CodeMirror per scheda, cronologia, ricerca e pianificazione delle bozze. |
| src/main.tsx | Stato delle schede, filtro, albero ricorsivo, navigazione e lettura React. |
| src/style.css | Layout e temi a variabili CSS. |

TypeScript compila il processo principale e il preload in CommonJS nella cartella build. Vite compila React in build/renderer con URL relativi. Electron carica il documento HTML locale senza server di sviluppo.

## Apertura e lettura

1. Il dialogo nativo restituisce al processo principale una selezione esplicita. Annullare mantiene la sessione precedente.
2. Il processo principale risolve il percorso reale e costruisce un elenco ordinato di identificatori relativi con separatore slash. La scansione include i Markdown locali anche in percorsi che iniziano con un punto o corrispondono a regole di `.gitignore`. Esclude `.git`, `node_modules` e link simbolici. Le cartelle vuote non appaiono. Un errore di accesso durante la scansione impedisce il cambio di repository.
3. Il renderer riceve nome, identificatori e documento iniziale. La modalità singola autorizza un unico identificatore. Cambiare repository azzera schede e filtro.
4. Per ogni lettura il processo principale verifica appartenenza all'elenco, percorso reale interno, tipo e dimensione del file. Conserva percorso e versione originale per identificatore di scheda. Il renderer mantiene le schede in memoria fino alla chiusura.
5. markdown-it, i suoi plugin e DOMPurify producono HTML filtrato. I titoli generano ancore e voci di navigazione. Un paragrafo [TOC] usa lo stesso indice. I link relativi vengono risolti rispetto alla directory del documento corrente.

## Confini e limiti

Il renderer usa sandbox e isolamento del contesto, senza Node.js. Le richieste di navigazione e apertura finestre sono bloccate. La politica dei contenuti limita le risorse e il lettore ignora HTML incorporato e immagini remote. Il percorso assoluto della radice resta nel processo principale durante le normali operazioni.

L'elenco è in memoria. La scansione completa precede la visualizzazione e il filtro lavora sui percorsi. Misurare tempi e memoria su raccolte grandi prima di introdurre indicizzazione incrementale. La 1.0 non persiste sessione o preferenze.

## Scrittura e recupero nella 0.2

Il renderer invia una chiave di scheda e il testo. Il processo principale determina il percorso dalla sessione o dal dialogo nativo. Per i file UTF-8 invariati mantiene tutti i byte. Dopo modifiche conserva il BOM e applica il primo terminatore di riga rilevato. Scrive e sincronizza un temporaneo adiacente, ricontrolla i byte della destinazione e sostituisce il file tramite rename. Per un file nuovo usa un hard link per evitare sovrascritture concorrenti. Questa operazione richiede un filesystem che supporti i collegamenti fisici, come NTFS.

Una sola istanza accede alle bozze. Ogni scheda modificata pianifica una copia dopo 350 ms e la coda serializza scritture e rimozioni. Il recupero ripristina testo e nome senza riutilizzare autorizzazioni della sessione precedente. La chiusura della finestra passa dal renderer per gestire le conferme. L'anteprima affiancata viene aggiornata dopo una pausa di 120 ms nella digitazione.


## Editor Live

src/live.ts usa un campo di stato CodeMirror e sostituisce i blocchi fuori dalla selezione con widget. src/render.ts usa lo stesso parser per i widget, la lettura e l'esportazione. MathJax genera SVG locali, Mermaid genera SVG per immagini e canvas, Shiki carica grammatiche locali. Il testo originale resta in CodeMirror. In Live le note e gli indici che dipendono da altri blocchi si consultano nella vista di lettura.

## Indice e manutenzione

desktop/catalog.ts calcola riferimenti e titoli e costruisce SQLite FTS5 in memoria. desktop/features.ts osserva la cartella con fs.watch e ricostruisce l'indice dopo una pausa di 450 ms. Gli aggiornamenti obsoleti vengono ignorati. L'indice è indipendente dalle bozze. src/panels.tsx usa Cytoscape per il grafo.

desktop/links.ts riconosce i collegamenti in linea e WikiLink. Per lo spostamento il processo principale calcola il piano, mostra i percorsi e verifica i contenuti durante la scrittura. Conserva le operazioni inverse in RAM. Un errore avvia il ripristino. Un guasto di alimentazione o nuovi conflitti durante il ripristino richiedono verifica manuale.

## Esportazione e pacchetti

src/export.ts raccoglie i capitoli, assegna prefissi alle ancore e risolve le immagini dalla cartella di ciascun sorgente. desktop/publish.ts usa Chromium per PDF e Pandoc via execFile per DOCX, EPUB 3 e LaTeX. HTML e sito usano risorse incorporate. LaTeX conserva immagini in una cartella separata.

Per MOBI, Mark3 rende le formule come immagini PNG e genera un EPUB temporaneo con Pandoc. Il comando locale `ebook-convert` di Calibre lo converte in MOBI. Mark3 copia il risultato nella destinazione scelta e rimuove i file temporanei.

tools/package.cjs prepara il processo principale con esbuild, copia il preload e il renderer e costruisce ASAR, installer NSIS e ZIP con electron-builder. tools/third-party.cjs verifica le versioni e gli hash dei sorgenti e delle licenze. I pacchetti includono resources/LICENSE.txt, resources/NOTICES.txt e resources/third-party. Pandoc è esterno. desktop/pandoc.ts cerca la copia portatile in pandoc/pandoc.exe accanto a Mark3.exe, le installazioni Windows e infine le directory assolute del PATH.
