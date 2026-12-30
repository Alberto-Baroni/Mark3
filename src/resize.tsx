import { ui } from "./locale";
import { useLayoutEffect, useRef } from "react";

const labels = {
  repository: "Repository",
  outline: ui("Struttura"),
  source: ui("Sorgente Markdown"),
  search: ui("Cerca e sostituisci"),
  proof: ui("Correttore"),
  check: ui("Verifica Markdown"),
  ai: ui("Proposta IA"),
  diagram: ui("Codice Mermaid"),
};
type Pane = keyof typeof labels;

// Both CodeMirror and React use the same keyboard and pointer behaviour.
export function bindDivider(
  bar: HTMLElement,
  pane: Pane,
  measure?: () => void,
) {
  const rows = ["search", "proof", "check"].includes(pane);
  const reverse = pane === "outline";
  const target = (
    reverse ? bar.nextElementSibling : bar.previousElementSibling
  ) as HTMLElement;
  const key = "layout." + pane,
    property = "--size-" + pane;
  const style = document.documentElement.style;
  const size = () => (rows ? target.offsetHeight : target.offsetWidth);
  const position = (e: PointerEvent) => (rows ? e.clientY : e.clientX);
  const saved = Number(localStorage.getItem(key));
  if (saved > 0 && Number.isFinite(saved))
    style.setProperty(property, saved + "px");
  bar.className = "divider " + (rows ? "rows" : "columns") + " divider-" + pane;
  bar.tabIndex = 0;
  bar.setAttribute("role", "separator");
  bar.setAttribute("aria-label", labels[pane]);
  bar.setAttribute("aria-orientation", rows ? "horizontal" : "vertical");
  bar.title =
    labels[pane] +
    ui(" · Trascina per ridimensionare · Doppio clic per ripristinare");
  const observer = new ResizeObserver(() => {
    if (!size()) return;
    bar.setAttribute("aria-valuenow", String(size()));
    bar.setAttribute(
      "aria-valuemax",
      String(rows ? window.innerHeight : window.innerWidth),
    );
    bar.setAttribute("aria-valuetext", size() + ui(" pixel"));
    measure?.();
  });
  observer.observe(target);
  function resize(px: number) {
    style.setProperty(property, Math.max(0, px) + "px");
  }
  function save() {
    const actual = size();
    if (!actual) return;
    resize(actual);
    localStorage.setItem(key, String(actual));
  }
  function reset() {
    style.removeProperty(property);
    localStorage.removeItem(key);
  }
  let drag: { pointer: number; start: number; initial: number } | undefined;
  bar.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return;
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    drag = { pointer: e.pointerId, start: position(e), initial: size() };
    bar.classList.add("dragging");
  };
  bar.onpointermove = (e) => {
    if (drag?.pointer === e.pointerId)
      resize(drag.initial + (reverse ? -1 : 1) * (position(e) - drag.start));
  };
  bar.onlostpointercapture = (e) => {
    if (drag?.pointer !== e.pointerId) return;
    if (position(e) !== drag.start || size() !== drag.initial) save();
    drag = undefined;
    bar.classList.remove("dragging");
  };
  bar.ondblclick = reset;
  bar.onkeydown = (e) => {
    const less = rows ? "ArrowUp" : "ArrowLeft",
      more = rows ? "ArrowDown" : "ArrowRight";
    if (e.key === "Enter" || e.key === "Home") reset();
    else if (e.key === less || e.key === more) {
      resize(
        size() +
          ((e.key === more) !== reverse ? 1 : -1) * (e.shiftKey ? 40 : 10),
      );
      save();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return () => observer.disconnect();
}
export function Divider({
  pane,
  inert = false,
}: {
  pane: Pane;
  inert?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => bindDivider(ref.current!, pane), [pane]);
  return <div ref={ref} inert={inert} />;
}
