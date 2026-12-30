import { useLayoutEffect, useRef, useState } from "react";
import { Updates } from "./updates";
import type { UpdateState } from "../desktop/updateService";
import {
  BookOpen,
  Keyboard,
  Search,
  X,
  FileText,
  PenLine,
  SearchCode,
  SpellCheck,
  Workflow,
  FolderTree,
  ArrowUpFromLine,
  Sparkles,
  PanelsTopLeft,
  type LucideIcon,
} from "lucide-react";
import "./help.css";

type Topic = {
  title: string;
  icon: LucideIcon;
  items: [string, string, string?][];
};
const topics: Topic[] = [
  {
    title: "File e schede",
    icon: FileText,
    items: [
      [
        "Nuovo documento",
        "Crea una scheda vuota. Al primo salvataggio scegli nome e cartella.",
        "Ctrl+N",
      ],
      [
        "Apri file",
        "Scegli un file .md o .markdown. Per seguire collegamenti ad altri documenti apri la cartella come repository.",
        "Ctrl+O",
      ],
      [
        "Apri repository",
        "Seleziona la cartella principale. Mark3 indicizza anche i documenti nelle sottocartelle.",
        "Ctrl+Maiusc+O",
      ],
      [
        "Recenti",
        "Riapri gli ultimi 10 repository e gli ultimi 10 file dal menu Recenti. La X rimuove solo la voce dall’elenco locale e lascia il file o la cartella sul disco.",
      ],
      [
        "Salva",
        "Scrivi le modifiche della scheda attiva. Il pallino accanto al nome indica modifiche non salvate.",
        "Ctrl+S",
      ],
      [
        "Salva con nome",
        "Scegli una nuova destinazione. Usa questo comando anche per conservare la tua versione in caso di conflitto sul disco.",
        "Ctrl+Maiusc+S",
      ],
      [
        "Chiudi scheda",
        "Se ci sono modifiche puoi salvarle, scartarle o annullare la chiusura.",
        "Ctrl+W",
      ],
      [
        "Recupera una bozza",
        "Dopo una chiusura imprevista, controlla le schede recuperate e usa Salva con nome per conservarle.",
      ],
    ],
  },
  {
    title: "Scrittura",
    icon: PenLine,
    items: [
      [
        "Annulla",
        "Annulla l’ultima modifica nel sorgente, inclusi gli inserimenti dell’assistente IA.",
        "Ctrl+Z",
      ],
      ["Ripeti", "Ripristina una modifica annullata.", "Ctrl+Y"],
      [
        "Seleziona tutto",
        "Seleziona tutto il testo del campo attivo.",
        "Ctrl+A",
      ],
      [
        "Taglia, copia e incolla",
        "Usa questi comandi nel sorgente o nei campi di testo.",
        "Ctrl+X|Ctrl+C|Ctrl+V",
      ],
      [
        "Sposta una riga",
        "Sposta in alto o in basso le righe selezionate.",
        "Alt+↑|Alt+↓",
      ],
      [
        "Duplica una riga",
        "Copia le righe selezionate sopra o sotto.",
        "Alt+Maiusc+↑|Alt+Maiusc+↓",
      ],
      [
        "Più cursori",
        "Tieni premuto Alt e fai clic in punti diversi. Ripeti il clic su un cursore per rimuoverlo. Esc torna a una sola selezione.",
        "Alt+Clic",
      ],
      [
        "Selezione a colonne",
        "Tieni premuto Alt e trascina nel testo per selezionare un rettangolo.",
        "Alt+Trascina",
      ],
      [
        "Occorrenza successiva",
        "Seleziona una parola e ripeti il comando per aggiungere altre occorrenze alla selezione.",
        "Ctrl+D",
      ],
      [
        "Suggerimenti e completamento",
        "Apri i suggerimenti nel sorgente. Usa le frecce e conferma con Invio o Tab. Esc chiude l’elenco.",
        "Ctrl+Spazio",
      ],
      [
        "Campi dei modelli",
        "Dopo aver inserito un modello, passa al campo seguente o precedente.",
        "Tab|Maiusc+Tab",
      ],
    ],
  },
  {
    title: "Cerca e naviga",
    icon: SearchCode,
    items: [
      [
        "Cerca e sostituisci",
        "Apri il pannello nel documento. Puoi distinguere maiuscole e minuscole, cercare parole intere o selezionare tutti i risultati.",
        "Ctrl+F|Ctrl+H",
      ],
      [
        "Risultato successivo",
        "Nel campo Cerca premi Invio. Nel campo Sostituisci con, Invio sostituisce la corrispondenza corrente.",
        "Invio|F3",
      ],
      [
        "Risultato precedente",
        "Torna alla corrispondenza precedente nel pannello di ricerca.",
        "Maiusc+Invio|Maiusc+F3",
      ],
      [
        "Espressioni regolari (regex)",
        "Scegli Espressione regolare. Per invertire Rossi, Mario cerca (\\w+), (\\w+) e sostituisci con $2 $1. Usa $& per il testo completo.",
      ],
      [
        "Vai alla riga",
        "Inserisci 25 per la riga 25 o 25:8 per la colonna 8. Conferma con Invio. Puoi anche fare clic sulla posizione in basso.",
        "Ctrl+G",
      ],
      [
        "Struttura e numeri di riga",
        "Seleziona un titolo in Struttura per raggiungerlo. In Impostazioni → Aspetto ed editor attiva Numeri di riga per vedere la numerazione nel sorgente.",
      ],
      [
        "Chiudi pannello",
        "Esci dalla ricerca, dai suggerimenti, da Vai alla riga o dalla guida.",
        "Esc",
      ],
    ],
  },
  {
    title: "Markdown",
    icon: BookOpen,
    items: [
      [
        "Modelli rapidi",
        "Digita / su una riga vuota e continua a scrivere per filtrare. Prova /titolo, /sezione, /citazione o /yaml.",
      ],
      [
        "Formattazione",
        "Usa **grassetto**, *corsivo* e ~~barrato~~ oppure digita /grassetto, /corsivo o /barrato.",
      ],
      [
        "Tabelle, elenchi e attività",
        "Digita /tabella, /elenco, /numerato o /attività. In una lista di attività usa - [ ] per una voce aperta e - [x] per una completata.",
      ],
      [
        "Indice e note a piè di pagina",
        "Scrivi [TOC] su una riga a sé per creare l’indice dai titoli. Con /nota inserisci il riferimento e la definizione.",
      ],
      [
        "Immagini",
        "Salva prima il documento. Usa Immagine o incolla uno screenshot. I percorsi relativi partono dalla cartella del file, / dalla radice della libreria. Le immagini remote restano bloccate.",
      ],
      [
        "Codice e formule",
        "Usa /codice e indica il linguaggio per la colorazione. Scrivi $x^2$ per una formula in linea o usa /formula per un blocco LaTeX con MathJax.",
      ],
      [
        "Modificare una formula con un doppio clic",
        "In Modifica, fai doppio clic sul testo della formula o sui delimitatori $ o $$. Puoi anche fare doppio clic sulla formula nell’anteprima in Lettura, Affianca o Live. Premi Aggiorna formula per applicare le modifiche.",
      ],
      [
        "Editor di formule",
        "Apri Formula (Σ) e scegli un modello in modalità Visuale. Per una frazione, scrivi il numeratore, premi Tab e scrivi il denominatore. Puoi anche fare clic nelle caselle e inserire altri modelli al loro interno. Seleziona In linea o Blocco e conferma con Ctrl+Invio. Per modificare una formula, posiziona il cursore al suo interno o sceglila dall’elenco. In Lettura le nuove formule vengono aggiunte in fondo. Il pulsante LaTeX mostra il sorgente.",
      ],
    ],
  },
  {
    title: "Correzione",
    icon: SpellCheck,
    items: [
      [
        "Verifica Markdown",
        "Seleziona un avviso per raggiungere la riga. Correggi con IA propone una modifica da revisionare.",
        "Ctrl+Maiusc+M",
      ],
      [
        "Correttore ortografico",
        "In Impostazioni → Correttore scegli le lingue predefinite o quelle del documento corrente. Spunta le altre lingue in «Anche in». Hunspell usa inizialmente Italiano ed English US. «Usa per repository» salva la combinazione per la cartella. Con F7 rivedi le segnalazioni.",
        "F7",
      ],
      [
        "Sigle maiuscole",
        "Di default «Ignora sigle maiuscole» esclude dal controllo ortografico tutte le parole scritte interamente in maiuscolo, come UI e SDK. La scelta vale per tutti i documenti e resta salvata nel profilo locale.",
      ],
      [
        "Correggere una parola",
        "Fai clic destro su una parola sottolineata per sostituirla, ignorarla o aggiungerla al dizionario personale o del repository. Le nuove parole vengono salvate nella lingua principale.",
      ],
      [
        "Lingua automatica",
        "In modalità Auto il campo lang del front matter YAML ha precedenza sulla lingua del repository. Per esempio, lang: it-IT.",
      ],
      [
        "Grammatica con LanguageTool",
        "In Impostazioni → Correttore scegli Configura LanguageTool e indica languagetool-commandline.jar della distribuzione locale. Premi F7 e scegli Verifica grammatica. Richiede Java e usa solo la lingua principale.",
      ],
    ],
  },
  {
    title: "Diagrammi",
    icon: Workflow,
    items: [
      [
        "Crea un diagramma Mermaid",
        "Apri Mermaid, scegli un modello e modifica il codice a sinistra. Controlla l’anteprima e premi Inserisci diagramma. Nel sorgente puoi anche digitare /mermaid.",
      ],
      [
        "Aggiorna uno schema",
        "Porta il cursore dentro il blocco Mermaid oppure selezionalo per riga nell’editor dei diagrammi. Conferma con Aggiorna diagramma.",
      ],
      [
        "Esporta SVG o PNG",
        "Usa i pulsanti sotto l’anteprima del diagramma. Zoom ingrandisce il risultato in Lettura.",
      ],
      [
        "Genera con IA",
        "Descrivi nodi e relazioni. Per modificare uno schema scegli Diagramma attuale come contesto. In caso di errore usa Correggi con IA e verifica il risultato.",
      ],
    ],
  },
  {
    title: "Repository e Git",
    icon: FolderTree,
    items: [
      [
        "Ricerca vettoriale ed embedding",
        "In Impostazioni → Ricerca vettoriale scegli il server e il modello di embedding. Salva i file e apri Ricerca vettoriale nel pannello Repository. Premi Indicizza documento oppure Aggiorna repository, poi cerca per significato.",
      ],
      [
        "Chat RAG con riferimenti",
        "Indica il modello chat in Impostazioni → Ricerca vettoriale. Chiedi alla chat usa gli estratti più vicini alla domanda. I numeri tra parentesi quadre aprono i passaggi citati. La cronologia resta in memoria fino al cambio della libreria o alla chiusura dell’app.",
      ],
      [
        "Ricerca nella libreria",
        "Nel campo Cerca testo digita parole, tag:tecnica o path:guide. Usa Filtra percorsi per restringere l’albero dei file e la freccia circolare per aggiornare l’indice.",
      ],
      [
        "WikiLink e collegamenti",
        "Scrivi [[ per scegliere un documento e aggiungi # per un titolo. Puoi anche usare /link. In entrata e In uscita mostrano i riferimenti tra file.",
      ],
      [
        "Grafo e organizzazione",
        "In Grafo trovi a sinistra chi cita il file centrale e a destra i file a cui rimanda. Seleziona un file per portarlo al centro o usa Apri documento per leggerlo. In Repository puoi cercare per percorso e filtrare i file con link interrotti. In Organizza rinomina o sposta il file usando un percorso relativo. Controlla i riferimenti nella conferma.",
      ],
      [
        "Storico file, blame e confronto",
        "Apri un documento in un repository Git. In Storico file scegli le revisioni da confrontare o consulta l’autore delle righe.",
      ],
      [
        "Operazioni Git",
        "Prepara i file da includere nel commit. Salva le modifiche prima di cambiare branch o eseguire pull. Le operazioni verso un server remoto possono richiedere rete.",
      ],
    ],
  },
  {
    title: "Esportazione",
    icon: ArrowUpFromLine,
    items: [
      [
        "Esporta un documento",
        "Apri Esporta e scegli il formato. Per DOCX, LaTeX, EPUB e MOBI installa Pandoc oppure metti pandoc.exe in una cartella pandoc accanto a Mark3.exe. Per MOBI installa anche Calibre. PDF, HTML, Markdown e Sito offline funzionano senza Pandoc. Premi Crea documento e scegli la destinazione.",
      ],
      [
        "Manuale con più capitoli",
        "Seleziona i file o Tutto il repository. Usa la freccia per riordinare i capitoli. L’esportazione include le modifiche delle schede aperte.",
      ],
      [
        "Impaginazione",
        "Per il PDF imposta margini, numerazione e piè di pagina. Per DOCX puoi scegliere un modello Word. Verifica gli avvisi sulle risorse mancanti.",
      ],
    ],
  },
  {
    title: "IA e MCP",
    icon: Sparkles,
    items: [
      [
        "Configura il modello locale",
        "In Impostazioni → Assistente IA scegli Ollama o LM Studio, verifica l’indirizzo e premi Carica modelli. Puoi anche inserire l’ID di un modello compatibile con le API OpenAI.",
      ],
      [
        "OpenAI e Claude",
        "In Impostazioni → Assistente IA scegli OpenAI o Claude (Anthropic). Inserisci la chiave API, premi Salva chiave per riutilizzarla ai prossimi avvii e scegli un modello di chat. Il fornitore riceve il prompt e il contesto scelto e può addebitare costi. Per inviare anche domande ed estratti dalla chat del repository, attiva la casella nel pannello di ricerca vettoriale.",
      ],
      [
        "Custom OpenAI API",
        "Scegli il profilo di rete privata e indica l’URL base del server, ad esempio https://server.local:8000/v1. Premi Salva chiave per conservarla cifrata sul PC. Controlla la destinazione prima di inviare contenuti.",
      ],
      [
        "Genera o riscrivi testo",
        "Scrivi il prompt e scegli se includere la selezione o l’intero documento. Controlla la proposta prima di inserirla. In Lettura il testo viene aggiunto in fondo.",
      ],
      [
        "Collega un agente MCP",
        "Apri una libreria e scegli MCP → Avvia MCP. La scrittura è facoltativa. Copia la configurazione privata nel client, proteggi il token e usa Arresta MCP per revocarlo.",
      ],
    ],
  },
  {
    title: "Vista e temi",
    icon: PanelsTopLeft,
    items: [
      [
        "Guida e scorciatoie",
        "Apri la guida offline anche sopra una finestra di lavoro. F1 o Esc la chiude.",
        "F1",
      ],
      [
        "Lettura e modifica",
        "Da Lettura passa al sorgente. Dalle modalità di scrittura torna alla lettura.",
        "Ctrl+E",
      ],
      [
        "Opzioni di lettura",
        "In Impostazioni → Aspetto ed editor scegli la larghezza della pagina, lo zoom e la dimensione dei caratteri. Lo zoom ridimensiona anche immagini e tabelle. Le preferenze valgono per tutti i documenti in Lettura e Affianca.",
      ],
      [
        "Affianca",
        "Mostra sorgente Markdown e anteprima insieme. Trascina il separatore per regolare le larghezze. Attiva Sincronizza per scorrere entrambi i riquadri partendo da uno dei due. Mark3 ricorda la scelta.",
        "Ctrl+P",
      ],
      [
        "Live, Focus e macchina da scrivere",
        "In Live fai clic su un blocco per modificarlo. In Impostazioni → Aspetto ed editor attiva Focus per attenuare il testo circostante o Macchina da scrivere per mantenere la riga attiva vicino al centro.",
      ],
      [
        "Ridimensiona i pannelli",
        "Trascina i separatori oppure raggiungili con Tab e usa le frecce. Tieni premuto Maiusc per passi più grandi. Doppio clic, Invio o Home ripristinano la misura iniziale.",
      ],
      [
        "Tema chiaro, scuro e CSS",
        "Cambia tema dalla barra superiore o da Impostazioni → Aspetto ed editor. Con Carica CSS salvi una copia del tema per i prossimi avvii. Per rimuoverla scegli Ripristina tema o premi Maiusc+Esc.",
        "Maiusc+Esc",
      ],
    ],
  },
];
const contexts: Record<string, string> = {
  Vettori: "Repository e Git",
  Mermaid: "Diagrammi",
  Formula: "Markdown",
  AI: "IA e MCP",
  MCP: "IA e MCP",
  Esporta: "Esportazione",
  Git: "Repository e Git",
  Organizza: "Repository e Git",
  Grafo: "Repository e Git",
  "Storico file": "Repository e Git",
  Impostazioni: "Vista e temi",
  proof: "Correzione",
  check: "Correzione",
  goto: "Cerca e naviga",
  search: "Cerca e naviga",
};
function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(shift|maiuscolo)\b/g, "maiusc")
    .replace(/\bcontrol\b/g, "ctrl")
    .replace(/\benter\b/g, "invio")
    .replace(/\bspace\b/g, "spazio")
    .replace(/\s*\+\s*/g, "+");
}
export function Help({
  updates, install,
  close,
  context,
}: {
  updates?: UpdateState;
  install: () => void;
  close: () => void;
  context: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [query, search] = useState("");
  const [showUpdates, toggle] = useState(false);
  const [filter, select] = useState(contexts[context] || "Scorciatoie");
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector("input")?.focus();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    results.current?.scrollTo(0, 0);
  }, [filter, query]);
  const phrase = normalize(query).trim();
  const terms = phrase.split(/\s+/).filter(Boolean);
  const exactShortcut =
    phrase.includes("+") &&
    topics.some((topic) =>
      topic.items.some(([, , keys]) =>
        normalize(keys ?? "")
          .split("|")
          .includes(phrase),
      ),
    );
  const groups = topics
    .map((t) => ({
      ...t,
      items: t.items.filter(([title, desc, keys]) => {
        if (!terms.length)
          return (
            filter === "Tutto" ||
            filter === t.title ||
            (filter === "Scorciatoie" && keys)
          );
        if (exactShortcut)
          return normalize(keys ?? "")
            .split("|")
            .includes(phrase);
        const match = normalize([t.title, title, desc, keys].join(" "));
        return terms.every((q) => match.includes(q));
      }),
    }))
    .filter((t) => t.items.length);
  const count = groups.reduce((n, t) => n + t.items.length, 0);
  return (
    <dialog
      className="help"
      ref={dialog}
      aria-labelledby="help-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="help-top">
        <h2 id="help-title">Guida di Mark3</h2>
        {updates && <button className="updates-toggle" aria-pressed={showUpdates}
          onClick={() => toggle(!showUpdates)}>
          {showUpdates ? "Torna alla guida" : "Verifica aggiornamenti"}
          {!showUpdates && updates.release && " · " + updates.release.version}
        </button>}
        <button
          aria-label="Chiudi guida"
          title="Chiudi guida · Esc"
          onClick={close}
        >
          <X />
        </button>
      </div>
      {showUpdates && updates ? <Updates state={updates} install={install} /> : <>
      <div className="help-search">
        <Search />
        <input
          type="search"
          aria-label="Cerca nella guida"
          placeholder="Cerca una funzione o una scorciatoia, ad esempio Ctrl+S, regex o Mermaid"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="help-body">
        <nav aria-label="Argomenti della guida">
          {[
            { title: "Scorciatoie", icon: Keyboard },
            { title: "Tutto", icon: BookOpen },
            ...topics,
          ].map(({ title, icon: Icon }) => (
            <button
              key={title}
              aria-pressed={!terms.length && filter === title}
              onClick={() => {
                search("");
                select(title);
              }}
            >
              <Icon />
              {title}
            </button>
          ))}
        </nav>
        <div
          className="help-results"
          ref={results}
          tabIndex={0}
          aria-label="Contenuti della guida"
        >
          <div className="help-count" role="status">
            {terms.length ? "Ricerca in tutta la guida" : filter} · {count}{" "}
            {count === 1 ? "voce" : "voci"}
          </div>
          {groups.map((t) => (
            <div key={t.title}>
              <h3>{t.title}</h3>
              {t.items.map(([title, description, keys]) => (
                <div className="help-entry" key={title}>
                  <div>
                    <strong>{title}</strong>
                    <p>{description}</p>
                  </div>
                  {keys && (
                    <div className="help-keys">
                      {keys.split("|").map((k) => (
                        <span key={k} aria-label={k}>
                          {k.split("+").map((key) => (
                            <kbd key={key}>{key}</kbd>
                          ))}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
          {!count && (
            <div className="help-empty">
              <p>Nessuna voce trovata. Prova un altro termine.</p>
              <button
                className="primary"
                onClick={() => {
                  search("");
                  select("Tutto");
                }}
              >
                Mostra tutta la guida
              </button>
            </div>
          )}
        </div>
      </div>
      </>}
    </dialog>
  );
}
