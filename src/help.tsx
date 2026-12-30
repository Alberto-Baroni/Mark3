import { ui } from "./locale";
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
    title: ui("File e schede"),
    icon: FileText,
    items: [
      [
        ui("Nuovo documento"),
        ui("Crea una scheda vuota. Al primo salvataggio scegli nome e cartella."),
        "Ctrl+N",
      ],
      [
        ui("Apri file"),
        ui("Scegli un file .md o .markdown. Per seguire collegamenti ad altri documenti apri la cartella come repository."),
        "Ctrl+O",
      ],
      [
        ui("Apri repository"),
        ui("Seleziona la cartella principale. Mark3 indicizza anche i documenti nelle sottocartelle."),
        ui("Ctrl+Maiusc+O"),
      ],
      [
        ui("Recenti"),
        ui("Riapri gli ultimi 10 repository e gli ultimi 10 file dal menu Recenti. La X rimuove solo la voce dall’elenco locale e lascia il file o la cartella sul disco."),
      ],
      [
        ui("Salva"),
        ui("Scrivi le modifiche della scheda attiva. Il pallino accanto al nome indica modifiche non salvate."),
        "Ctrl+S",
      ],
      [
        ui("Salva con nome"),
        ui("Scegli una nuova destinazione. Usa questo comando anche per conservare la tua versione in caso di conflitto sul disco."),
        ui("Ctrl+Maiusc+S"),
      ],
      [
        ui("Chiudi scheda"),
        ui("Se ci sono modifiche puoi salvarle, scartarle o annullare la chiusura."),
        "Ctrl+W",
      ],
      [
        ui("Recupera una bozza"),
        ui("Dopo una chiusura imprevista, controlla le schede recuperate e usa Salva con nome per conservarle."),
      ],
    ],
  },
  {
    title: ui("Scrittura"),
    icon: PenLine,
    items: [
      [
        ui("Annulla modifica"),
        ui("Annulla l’ultima modifica nel sorgente, inclusi gli inserimenti dell’assistente IA."),
        "Ctrl+Z",
      ],
      [ui("Ripeti"), ui("Ripristina una modifica annullata."), "Ctrl+Y"],
      [
        ui("Seleziona tutto"),
        ui("Seleziona tutto il testo del campo attivo."),
        "Ctrl+A",
      ],
      [
        ui("Taglia, copia e incolla"),
        ui("Usa questi comandi nel sorgente o nei campi di testo."),
        "Ctrl+X|Ctrl+C|Ctrl+V",
      ],
      [
        ui("Sposta una riga"),
        ui("Sposta in alto o in basso le righe selezionate."),
        "Alt+↑|Alt+↓",
      ],
      [
        ui("Duplica una riga"),
        ui("Copia le righe selezionate sopra o sotto."),
        ui("Alt+Maiusc+↑|Alt+Maiusc+↓"),
      ],
      [
        ui("Più cursori"),
        ui("Tieni premuto Alt e fai clic in punti diversi. Ripeti il clic su un cursore per rimuoverlo. Esc torna a una sola selezione."),
        ui("Alt+Clic"),
      ],
      [
        ui("Selezione a colonne"),
        ui("Tieni premuto Alt e trascina nel testo per selezionare un rettangolo."),
        ui("Alt+Trascina"),
      ],
      [
        ui("Occorrenza successiva"),
        ui("Seleziona una parola e ripeti il comando per aggiungere altre occorrenze alla selezione."),
        "Ctrl+D",
      ],
      [
        ui("Suggerimenti e completamento"),
        ui("Apri i suggerimenti nel sorgente. Usa le frecce e conferma con Invio o Tab. Esc chiude l’elenco."),
        ui("Ctrl+Spazio"),
      ],
      [
        ui("Campi dei modelli"),
        ui("Dopo aver inserito un modello, passa al campo seguente o precedente."),
        ui("Tab|Maiusc+Tab"),
      ],
    ],
  },
  {
    title: ui("Cerca e naviga"),
    icon: SearchCode,
    items: [
      [
        ui("Cerca e sostituisci"),
        ui("Apri il pannello nel documento. Puoi distinguere maiuscole e minuscole, cercare parole intere o selezionare tutti i risultati."),
        "Ctrl+F|Ctrl+H",
      ],
      [
        ui("Risultato successivo"),
        ui("Nel campo Cerca premi Invio. Nel campo Sostituisci con, Invio sostituisce la corrispondenza corrente."),
        ui("Invio|F3"),
      ],
      [
        ui("Risultato precedente"),
        ui("Torna alla corrispondenza precedente nel pannello di ricerca."),
        ui("Maiusc+Invio|Maiusc+F3"),
      ],
      [
        ui("Espressioni regolari (regex)"),
        ui("Scegli Espressione regolare. Per invertire Rossi, Mario cerca (\\w+), (\\w+) e sostituisci con $2 $1. Usa $& per il testo completo."),
      ],
      [
        ui("Vai alla riga"),
        ui("Inserisci 25 per la riga 25 o 25:8 per la colonna 8. Conferma con Invio. Puoi anche fare clic sulla posizione in basso."),
        "Ctrl+G",
      ],
      [
        ui("Struttura e numeri di riga"),
        ui("Seleziona un titolo in Struttura per raggiungerlo. In Impostazioni → Aspetto ed editor attiva Numeri di riga per vedere la numerazione nel sorgente."),
      ],
      [
        ui("Chiudi pannello"),
        ui("Esci dalla ricerca, dai suggerimenti, da Vai alla riga o dalla guida."),
        "Esc",
      ],
    ],
  },
  {
    title: "Markdown",
    icon: BookOpen,
    items: [
      [
        ui("Modelli rapidi"),
        ui("Digita / su una riga vuota e continua a scrivere per filtrare. Prova /titolo, /sezione, /citazione o /yaml."),
      ],
      [
        ui("Formattazione"),
        ui("Usa **grassetto**, *corsivo* e ~~barrato~~ oppure digita /grassetto, /corsivo o /barrato."),
      ],
      [
        ui("Tabelle, elenchi e attività"),
        ui("Digita /tabella, /elenco, /numerato o /attività. In una lista di attività usa - [ ] per una voce aperta e - [x] per una completata."),
      ],
      [
        ui("Indice e note a piè di pagina"),
        ui("Scrivi [TOC] su una riga a sé per creare l’indice dai titoli. Con /nota inserisci il riferimento e la definizione."),
      ],
      [
        ui("Immagini"),
        ui("Salva prima il documento. Usa Immagine o incolla uno screenshot. I percorsi relativi partono dalla cartella del file, / dalla radice della libreria. Le immagini remote restano bloccate."),
      ],
      [
        ui("Codice e formule"),
        ui("Usa /codice e indica il linguaggio per la colorazione. Scrivi $x^2$ per una formula in linea o usa /formula per un blocco LaTeX con MathJax."),
      ],
      [
        ui("Modificare una formula con un doppio clic"),
        ui("In Modifica, fai doppio clic sul testo della formula o sui delimitatori $ o $$. Puoi anche fare doppio clic sulla formula nell’anteprima in Lettura, Affianca o Live. Premi Aggiorna formula per applicare le modifiche."),
      ],
      [
        ui("Editor di formule"),
        ui("Apri Formula (Σ) e scegli un modello in modalità Visuale. Per una frazione, scrivi il numeratore, premi Tab e scrivi il denominatore. Puoi anche fare clic nelle caselle e inserire altri modelli al loro interno. Seleziona In linea o Blocco e conferma con Ctrl+Invio. Per modificare una formula, posiziona il cursore al suo interno o sceglila dall’elenco. In Lettura le nuove formule vengono aggiunte in fondo. Il pulsante LaTeX mostra il sorgente."),
      ],
    ],
  },
  {
    title: ui("Correzione"),
    icon: SpellCheck,
    items: [
      [
        ui("Verifica Markdown"),
        ui("Seleziona un avviso per raggiungere la riga. Correggi con IA propone una modifica da revisionare."),
        ui("Ctrl+Maiusc+M"),
      ],
      [
        ui("Correttore ortografico"),
        ui("In Impostazioni → Correttore scegli le lingue predefinite o quelle del documento corrente. Spunta le altre lingue in «Anche in». Hunspell usa inizialmente Italiano ed English US. «Usa per repository» salva la combinazione per la cartella. Con F7 rivedi le segnalazioni."),
        "F7",
      ],
      [
        ui("Sigle maiuscole"),
        ui("Di default «Ignora sigle maiuscole» esclude dal controllo ortografico tutte le parole scritte interamente in maiuscolo, come UI e SDK. La scelta vale per tutti i documenti e resta salvata nel profilo locale."),
      ],
      [
        ui("Correggere una parola"),
        ui("Fai clic destro su una parola sottolineata per sostituirla, ignorarla o aggiungerla al dizionario personale o del repository. Le nuove parole vengono salvate nella lingua principale."),
      ],
      [
        ui("Lingua automatica"),
        ui("In modalità Auto il campo lang del front matter YAML ha precedenza sulla lingua del repository. Per esempio, lang: it-IT."),
      ],
      [
        ui("Grammatica con LanguageTool"),
        ui("In Impostazioni → Correttore scegli Configura LanguageTool e indica languagetool-commandline.jar della distribuzione locale. Premi F7 e scegli Verifica grammatica. Richiede Java e usa solo la lingua principale."),
      ],
    ],
  },
  {
    title: ui("Diagrammi"),
    icon: Workflow,
    items: [
      [
        ui("Crea un diagramma Mermaid"),
        ui("Apri Mermaid, scegli un modello e modifica il codice a sinistra. Controlla l’anteprima e premi Inserisci diagramma. Nel sorgente puoi anche digitare /mermaid."),
      ],
      [
        ui("Aggiorna uno schema"),
        ui("Porta il cursore dentro il blocco Mermaid oppure selezionalo per riga nell’editor dei diagrammi. Conferma con Aggiorna diagramma."),
      ],
      [
        ui("Esporta SVG o PNG"),
        ui("Usa i pulsanti sotto l’anteprima del diagramma. Zoom ingrandisce il risultato in Lettura."),
      ],
      [
        ui("Genera con IA"),
        ui("Descrivi nodi e relazioni. Per modificare uno schema scegli Diagramma attuale come contesto. In caso di errore usa Correggi con IA e verifica il risultato."),
      ],
    ],
  },
  {
    title: ui("Repository e Git"),
    icon: FolderTree,
    items: [
      [
        ui("Ricerca vettoriale ed embedding"),
        ui("In Impostazioni → Ricerca vettoriale scegli il server e il modello di embedding. Salva i file e apri Ricerca vettoriale nel pannello Repository. Premi Indicizza documento oppure Aggiorna repository, poi cerca per significato."),
      ],
      [
        ui("Chat RAG con riferimenti"),
        ui("Indica il modello chat in Impostazioni → Ricerca vettoriale. Chiedi alla chat usa gli estratti più vicini alla domanda. I numeri tra parentesi quadre aprono i passaggi citati. La cronologia resta in memoria fino al cambio della libreria o alla chiusura dell’app."),
      ],
      [
        ui("Ricerca nella libreria"),
        ui("Nel campo Cerca testo digita parole, tag:tecnica o path:guide. Usa Filtra percorsi per restringere l’albero dei file e la freccia circolare per aggiornare l’indice."),
      ],
      [
        ui("WikiLink e collegamenti"),
        ui("Scrivi [[ per scegliere un documento e aggiungi # per un titolo. Puoi anche usare /link. In entrata e In uscita mostrano i riferimenti tra file."),
      ],
      [
        ui("Grafo e organizzazione"),
        ui("In Grafo trovi a sinistra chi cita il file centrale e a destra i file a cui rimanda. Seleziona un file per portarlo al centro o usa Apri documento per leggerlo. In Repository puoi cercare per percorso e filtrare i file con link interrotti. In Organizza rinomina o sposta il file usando un percorso relativo. Controlla i riferimenti nella conferma."),
      ],
      [
        ui("Storico file, blame e confronto"),
        ui("Apri un documento in un repository Git. In Storico file scegli le revisioni da confrontare o consulta l’autore delle righe."),
      ],
      [
        ui("Operazioni Git"),
        ui("Prepara i file da includere nel commit. Salva le modifiche prima di cambiare branch o eseguire pull. Le operazioni verso un server remoto possono richiedere rete."),
      ],
    ],
  },
  {
    title: ui("Esportazione"),
    icon: ArrowUpFromLine,
    items: [
      [
        ui("Esporta un documento"),
        ui("Apri Esporta e scegli il formato. Per DOCX, LaTeX, EPUB e MOBI installa Pandoc oppure metti pandoc.exe in una cartella pandoc accanto a Mark3.exe. Per MOBI installa anche Calibre. PDF, HTML, Markdown e Sito offline funzionano senza Pandoc. Premi Crea documento e scegli la destinazione."),
      ],
      [
        ui("Manuale con più capitoli"),
        ui("Seleziona i file o Tutto il repository. Usa la freccia per riordinare i capitoli. L’esportazione include le modifiche delle schede aperte."),
      ],
      [
        ui("Impaginazione"),
        ui("Per il PDF imposta margini, numerazione e piè di pagina. Per DOCX puoi scegliere un modello Word. Verifica gli avvisi sulle risorse mancanti."),
      ],
    ],
  },
  {
    title: ui("IA e MCP"),
    icon: Sparkles,
    items: [
      [
        ui("Configura il modello locale"),
        ui("In Impostazioni → Assistente IA scegli Ollama o LM Studio, verifica l’indirizzo e premi Carica modelli. Puoi anche inserire l’ID di un modello compatibile con le API OpenAI."),
      ],
      [
        ui("OpenAI e Claude"),
        ui("In Impostazioni → Assistente IA scegli OpenAI o Claude (Anthropic). Inserisci la chiave API, premi Salva chiave per riutilizzarla ai prossimi avvii e scegli un modello di chat. Il fornitore riceve il prompt e il contesto scelto e può addebitare costi. Per inviare anche domande ed estratti dalla chat del repository, attiva la casella nel pannello di ricerca vettoriale."),
      ],
      [
        "Custom OpenAI API",
        ui("Scegli il profilo di rete privata e indica l’URL base del server, ad esempio https://server.local:8000/v1. Premi Salva chiave per conservarla cifrata sul PC. Controlla la destinazione prima di inviare contenuti."),
      ],
      [
        ui("Genera o riscrivi testo"),
        ui("Scrivi il prompt e scegli se includere la selezione o l’intero documento. Controlla la proposta prima di inserirla. In Lettura il testo viene aggiunto in fondo."),
      ],
      [
        ui("Collega un agente MCP"),
        ui("Apri una libreria e scegli MCP → Avvia MCP. La scrittura è facoltativa. Copia la configurazione privata nel client, proteggi il token e usa Arresta MCP per revocarlo."),
      ],
    ],
  },
  {
    title: ui("Vista e temi"),
    icon: PanelsTopLeft,
    items: [
      [
        ui("Lingua dell’interfaccia"),
        ui("Mark3 segue la lingua di Windows. In Impostazioni → Aspetto ed editor scegli Italiano, English o Lingua di sistema e riavvia Mark3. Le lingue del correttore restano indipendenti."),
      ],
      [
        ui("Guida e scorciatoie"),
        ui("Apri la guida offline anche sopra una finestra di lavoro. F1 o Esc la chiude."),
        "F1",
      ],
      [
        ui("Lettura e modifica"),
        ui("Da Lettura passa al sorgente. Dalle modalità di scrittura torna alla lettura."),
        "Ctrl+E",
      ],
      [
        ui("Opzioni di lettura"),
        ui("In Impostazioni → Aspetto ed editor scegli la larghezza della pagina, lo zoom e la dimensione dei caratteri. Lo zoom ridimensiona anche immagini e tabelle. Le preferenze valgono per tutti i documenti in Lettura e Affianca."),
      ],
      [
        ui("Affianca"),
        ui("Mostra sorgente Markdown e anteprima insieme. Trascina il separatore per regolare le larghezze. Attiva Sincronizza per scorrere entrambi i riquadri partendo da uno dei due. Mark3 ricorda la scelta."),
        "Ctrl+P",
      ],
      [
        ui("Live, Focus e macchina da scrivere"),
        ui("In Live fai clic su un blocco per modificarlo. In Impostazioni → Aspetto ed editor attiva Focus per attenuare il testo circostante o Macchina da scrivere per mantenere la riga attiva vicino al centro."),
      ],
      [
        ui("Ridimensiona i pannelli"),
        ui("Trascina i separatori oppure raggiungili con Tab e usa le frecce. Tieni premuto Maiusc per passi più grandi. Doppio clic, Invio o Home ripristinano la misura iniziale."),
      ],
      [
        ui("Tema chiaro, scuro e CSS"),
        ui("Cambia tema dalla barra superiore o da Impostazioni → Aspetto ed editor. Con Carica CSS salvi una copia del tema per i prossimi avvii. Per rimuoverla scegli Ripristina tema o premi Maiusc+Esc."),
        ui("Maiusc+Esc"),
      ],
    ],
  },
];
const contexts: Record<string, string> = {
  Vettori: ui("Repository e Git"),
  Mermaid: ui("Diagrammi"),
  Formula: "Markdown",
  AI: ui("IA e MCP"),
  MCP: ui("IA e MCP"),
  Esporta: ui("Esportazione"),
  Git: ui("Repository e Git"),
  Organizza: ui("Repository e Git"),
  Grafo: ui("Repository e Git"),
  "Storico file": ui("Repository e Git"),
  Impostazioni: ui("Vista e temi"),
  proof: ui("Correzione"),
  check: ui("Correzione"),
  goto: ui("Cerca e naviga"),
  search: ui("Cerca e naviga"),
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
  const [filter, select] = useState(contexts[context] || ui("Scorciatoie"));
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
            filter === ui("Tutto") ||
            filter === t.title ||
            (filter === ui("Scorciatoie") && keys)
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
        <h2 id="help-title">{ui("Guida di Mark3")}</h2>
        {updates && <button className="updates-toggle" aria-pressed={showUpdates}
          onClick={() => toggle(!showUpdates)}>
          {showUpdates ? ui("Torna alla guida") : ui("Verifica aggiornamenti")}
          {!showUpdates && updates.release && " · " + updates.release.version}
        </button>}
        <button
          aria-label={ui("Chiudi guida")}
          title={ui("Chiudi guida · Esc")}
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
          aria-label={ui("Cerca nella guida")}
          placeholder={ui("Cerca una funzione o una scorciatoia, ad esempio Ctrl+S, regex o Mermaid")}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="help-body">
        <nav aria-label={ui("Argomenti della guida")}>
          {[
            { title: ui("Scorciatoie"), icon: Keyboard },
            { title: ui("Tutto"), icon: BookOpen },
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
          aria-label={ui("Contenuti della guida")}
        >
          <div className="help-count" role="status">
            {terms.length ? ui("Ricerca in tutta la guida") : filter} · {count}{" "}
            {count === 1 ? ui("voce") : ui("voci")}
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
              <p>{ui("Nessuna voce trovata. Prova un altro termine.")}</p>
              <button
                className="primary"
                onClick={() => {
                  search("");
                  select(ui("Tutto"));
                }}
              >
                {ui("Mostra tutta la guida")}
              </button>
            </div>
          )}
        </div>
      </div>
      </>}
    </dialog>
  );
}
