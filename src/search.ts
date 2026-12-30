import { ui } from "./locale";
import {
  search,
  SearchQuery,
  getSearchQuery,
  setSearchQuery,
  findNext,
  findPrevious,
  selectMatches,
  replaceNext,
  replaceAll,
  closeSearchPanel,
} from "@codemirror/search";
import { bindDivider } from "./resize";
import { runScopeHandlers } from "@codemirror/view";

export const documentSearch = search({
  top: true,
  literal: true,
  createPanel(view) {
    const dom = document.createElement("div");
    dom.className = "cm-search mark-search";
    dom.innerHTML =
      ui('<div><input name="search" main-field placeholder="Cerca nel documento" aria-label="Cerca"><button name="prev" title="Maiusc+Invio">Precedente</button><button name="next" title="Invio">Successivo</button><button name="select">Seleziona tutti</button><button name="close" aria-label="Chiudi ricerca">×</button></div>') +
      ui('<div><input name="replace" aria-label="Sostituisci con" placeholder="Sostituisci con"><button name="replace">Sostituisci</button><button name="replaceAll">Sostituisci tutto</button></div>') +
      ui('<div><select aria-label="Modalità ricerca"><option value="text">Testo semplice</option><option value="regex">Espressione regolare</option></select><label><input type="checkbox" name="case">Maiuscole/minuscole</label><label><input type="checkbox" name="word">Parola intera</label><output aria-live="polite"></output></div>') +
      ui("<small hidden>Gruppi di cattura: $1, $2… · Testo trovato: $&amp;</small>");
    const field = (name: string) =>
      dom.querySelector<HTMLInputElement>('input[name="' + name + '"]')!;
    const find = field("search"),
      replacement = field("replace"),
      exact = field("case"),
      word = field("word");
    const mode = dom.querySelector("select")!,
      status = dom.querySelector("output")!;
    const actions = {
      prev: findPrevious,
      next: findNext,
      select: selectMatches,
      replace: replaceNext,
      replaceAll,
    };
    const button = (name: string) =>
      dom.querySelector<HTMLButtonElement>('button[name="' + name + '"]')!;
    function sync() {
      const q = getSearchQuery(view.state);
      find.value = q.search;
      replacement.value = q.replace;
      mode.value = q.regexp ? "regex" : "text";
      exact.checked = q.caseSensitive;
      word.checked = q.wholeWord;
      dom.querySelector("small")!.hidden = !q.regexp;
      const invalid = !!q.search && !q.valid;
      find.setAttribute("aria-invalid", String(invalid));
      let count = 0;
      if (q.valid) {
        const cursor = q.getCursor(view.state);
        while (count <= 1000 && !cursor.next().done) count++;
      }
      status.textContent = invalid
        ? ui("Espressione non valida")
        : !q.search
          ? ""
          : count > 1000
            ? ui("Oltre 1000 risultati")
            : count === 1
              ? ui("1 risultato")
              : count + ui(" risultati");
      for (const name of Object.keys(actions)) button(name).disabled = !count;
    }
    dom.oninput = () => {
      const regexp = mode.value === "regex";
      const query = new SearchQuery({
        search: find.value,
        replace: replacement.value,
        literal: !regexp,
        regexp,
        caseSensitive: exact.checked,
        wholeWord: word.checked,
      });
      view.dispatch({ effects: setSearchQuery.of(query) });
    };
    for (const [name, command] of Object.entries(actions))
      button(name).onclick = () => command(view);
    button("close").onclick = () => closeSearchPanel(view);
    dom.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeSearchPanel(view);
      } else if (
        e.key === "Enter" &&
        (e.target === find || e.target === replacement)
      ) {
        e.preventDefault();
        if (getSearchQuery(view.state).valid)
          (e.target === replacement
            ? replaceNext
            : e.shiftKey
              ? findPrevious
              : findNext)(view);
      } else if (runScopeHandlers(view, e, "search-panel")) e.preventDefault();
    };
    const panel = document.createElement("div"),
      bar = document.createElement("div");
    panel.className = "search-container";
    panel.append(dom, bar);
    const dispose = bindDivider(bar, "search", () => view.requestMeasure());
    return {
      dom: panel,
      destroy: dispose,
      top: true,
      mount() {
        sync();
        find.focus();
        find.select();
      },
      update(u) {
        if (
          u.docChanged ||
          getSearchQuery(u.startState) !== getSearchQuery(u.state)
        )
          sync();
      },
    };
  },
});
