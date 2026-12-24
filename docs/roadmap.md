# Mark3 1.0.0 · Stato della roadmap

[Requisiti](requisiti.md) · [Architettura](architettura.md) · [Guida](../README.md)

Le tappe 0.3–1.0 sono state implementate nello stesso ciclo di sviluppo. Le verifiche si riferiscono alla build Windows x64.

| Tappa | Funzioni | Verifiche |
| --- | --- | --- |
| 0.1 | Cartelle, schede, collegamenti, indice | Navigazione e riuso delle schede |
| 0.2 | CodeMirror, salvataggio, bozze | Conflitto esterno, riavvio, annullamento |
| 0.3 | Live, focus, macchina da scrivere, temi, immagini, Shiki, MathJax, Mermaid | Modifica del blocco attivo, formule, codice, immagini, PNG e SVG |
| 0.4 | SQLite FTS5, YAML, WikiLink, riferimenti | Omonimi, alias, filtri, file esterni aggiunti e rimossi |
| 0.5 | Grafo, rinomina e manutenzione | Spostamento, ripristino e fallimento simulato della seconda scrittura |
| 0.6 | HTML, PDF, DOCX, LaTeX, ePub | Estrazione testo PDF, immagini, strutture Word, MathML e indice ePub |
| 0.7 | Capitoli, Markdown unificato e sito | Manuale di due file con immagini omonime, link interni e ricerca offline |
| 0.8 | Git opzionale | Staging, commit, cronologia, branch, diff, push e pull su remoto locale |
| 0.9–1.0 | Build e distribuzione | Eseguibile Windows, archivio ZIP e installer NSIS |

## Verifiche per la distribuzione pubblica

- Installazione e aggiornamento su Windows pulito con bozze preesistenti.
- Firma digitale del pacchetto, verifica degli obblighi di redistribuzione e prova con Git HTTPS autenticato.
- Test di accessibilità con lettore di schermo e misurazione su repository di grandi dimensioni.
- Verifica visiva degli stili in Microsoft Word, su lettori ePub e dopo compilazione del sorgente LaTeX.
