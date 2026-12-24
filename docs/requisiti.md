# Requisiti di Mark3

[TOC]

## Obiettivo

Scrivere e pubblicare manuali tecnici composti da file Markdown indipendenti. L'autore conserva il controllo dei sorgenti e può aprirli con altri strumenti. Git è opzionale. L'uso quotidiano deve funzionare offline.

## Lettura e navigazione

| ID | Comportamento verificabile nella 0.1 |
| --- | --- |
| R01 | Aprire un file .md o .markdown oppure una cartella senza creare metadati al suo interno. |
| R02 | Elencare i documenti per cartella, filtrare per percorso e dare precedenza al README nella radice. |
| R03 | Seguire link relativi anche tra sottocartelle, riusare la scheda del percorso già aperto e segnalare destinazioni mancanti. |
| R04 | Navigare dai titoli del pannello Struttura o da un paragrafo autonomo contenente `[TOC]`. |
| R05 | Leggere tabelle, liste, task list e note a piè di pagina. Passare dal tema chiaro allo scuro. |

## Scrittura

- **R06** Creare, modificare, annullare, ripristinare, salvare e salvare con nome. Alla chiusura offrire salvataggio, scarto o annullamento. Rilevare modifiche esterne prima di sovrascrivere. Recuperare bozze dopo un arresto.
- **R07** Alternare sorgente, lettura e anteprima integrata senza riscrivere il Markdown. Modificare tabelle, liste annidate, caselle di attività e note. Inserire immagini locali con percorsi relativi.
- **R08** In modalità focus attenuare il testo fuori dal paragrafo attivo. In modalità macchina da scrivere mantenere la riga corrente al centro. Consentire le due modalità insieme e separatamente.
- **R09** Personalizzare i temi tramite CSS locale, con anteprima e ripristino del tema predefinito.

## Contenuti tecnici

- **R10** Evidenziare il codice in base alla lingua del blocco. Conservare come testo le lingue sconosciute.
- **R11** Renderizzare formule LaTeX in linea e su riga separata con MathJax. Visualizzare i diagrammi Mermaid, inclusi i flowchart. In caso di errore mostrare sorgente e diagnostica senza interrompere la lettura.
- **R12** Offrire zoom ed esportazione SVG e PNG del singolo diagramma.

## Repository collegati

- **R13** Completare WikiLink, alias e sezioni. Distinguere gli omonimi per percorso. Mostrare riferimenti entranti, uscenti, grafo locale e globale, documenti isolati e collegamenti interrotti.
- **R14** Cercare nel testo, nei titoli e nei metadati YAML per autore, stato, percorso e tag. Aggiornare l'indice dopo modifiche esterne.
- **R15** Prima di rinominare o spostare mostrare i riferimenti da aggiornare, consentire annullamento e ripristino. Prima di eliminare evidenziare i riferimenti entranti.
- **R16** Integrare facoltativamente Git con stato, confronto, cronologia, clone, commit, branch e sincronizzazione esplicita.

## Pubblicazione

- **R17** Esportare un file, una selezione ordinabile o un repository in PDF, DOCX, HTML, LaTeX ed ePub. Offrire anche sito HTML offline e Markdown unificato.
- **R18** Gestire copertina, indice, numerazione, stili Word, margini e piè di pagina PDF. Trasformare i link tra capitoli in riferimenti interni. Segnalare riferimenti esclusi, risorse mancanti e dipendenze assenti prima della conversione.
- **R19** Verificare su un manuale campione con formule, diagrammi, immagini, tabelle e note che ogni formato conservi i contenuti. In Word mantenere modificabili testo e tabelle. In ePub verificare ordine di lettura e navigazione.

## Prova di lettura

- [x] Aprire il repository
- [ ] Consultare la [roadmap](roadmap.md) e tornare alla [pagina iniziale](../README.md)

La lettura lascia intatto il sorgente.[^file]

[^file]: Le caselle di attività sono disabilitate nella versione 0.1.
