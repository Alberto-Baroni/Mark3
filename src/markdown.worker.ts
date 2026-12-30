import { ui } from "./locale";
import { lint } from "markdownlint/sync";

const rules: Record<string, string> = {
  MD001: ui("Livello del titolo saltato"),
  MD011: ui("Le parentesi del collegamento sono invertite"),
  MD018: ui("Aggiungi uno spazio dopo i simboli # del titolo"),
  MD019: ui("Usa un solo spazio dopo i simboli # del titolo"),
  MD020: ui("Separa il titolo dai simboli # iniziali e finali"),
  MD021: ui("Troppi spazi nel titolo delimitato da #"),
  MD022: ui("Separa il titolo dal testo con una riga vuota"),
  MD023: ui("Allinea il titolo a sinistra"),
  MD027: ui("Usa un solo spazio dopo il simbolo di citazione"),
  MD031: ui("Separa il blocco di codice dal testo con una riga vuota"),
  MD032: ui("Separa la lista dal testo con una riga vuota"),
  MD037: ui("Rimuovi gli spazi interni ai delimitatori di enfasi"),
  MD038: ui("Controlla gli spazi interni al codice in linea"),
  MD039: ui("Controlla gli spazi nel testo del collegamento"),
  MD042: ui("Manca la destinazione del collegamento"),
  MD045: ui("Immagine senza testo alternativo"),
  MD051: ui("La sezione indicata nel collegamento non esiste"),
  MD053: ui("Definizione di riferimento non utilizzata"),
  MD055: ui("Le barre verticali ai bordi della tabella non sono uniformi"),
  MD056: ui("Il numero di colonne della tabella non è uniforme"),
  MD058: ui("Separa la tabella dal testo con una riga vuota"),
};
export type Finding = {
  line: number;
  column: number;
  length: number;
  code: string;
  message: string;
  severity: "error" | "warning";
};
function check(text: string) {
  const result = lint({
    strings: { doc: text },
    noInlineConfig: true,
    config: {
      default: false,
      ...Object.fromEntries(Object.keys(rules).map((k) => [k, true])),
    },
  });
  const issues: Finding[] = result.doc.map((item) => {
    const code = item.ruleNames[0];
    return {
      line: item.lineNumber,
      column: item.errorRange?.[0] ?? 1,
      length: item.errorRange?.[1] ?? 1,
      code,
      message: rules[code],
      severity: ["MD011", "MD018", "MD042", "MD051", "MD056"].includes(code)
        ? "error"
        : "warning",
    };
  });
  // CommonMark accepts an unterminated fence through EOF. Flag likely omissions.
  let fence: string | undefined,
    opening = 0;
  const rows = text.split("\n");
  for (let i = 0; i < rows.length; i++) {
    const match = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(rows[i]);
    if (!match) continue;
    if (fence) {
      if (match[1].startsWith(fence) && !match[2].trim()) fence = undefined;
    } else if (!match[1].startsWith("\x60") || !match[2].includes("\x60")) {
      opening = i + 1;
      fence = match[1];
    }
  }
  if (fence)
    issues.push({
      line: opening,
      column: 1,
      length: fence.length,
      code: ui("Blocco"),
      message:
        ui("Possibile blocco di codice non chiuso. Aggiungi ") +
        fence +
        ui(" su una riga separata."),
      severity: "warning",
    });
  return issues.sort((a, b) => a.line - b.line || a.column - b.column);
}
self.onmessage = (event: MessageEvent<string>) => {
  try {
    self.postMessage({ issues: check(event.data) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
