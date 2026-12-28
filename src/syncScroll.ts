import type { EditorView } from "@codemirror/view";

type Point = [number, number];

export function syncScroll(view: EditorView, article: HTMLElement) {
  const panes = [view.scrollDOM, article.parentElement!];
  const expected: (number | undefined)[] = [];
  let driver = 0;
  let points: Point[] = [];

  function measure() {
    const [editor, preview] = panes;
    const end: Point = [
      editor.scrollHeight - editor.clientHeight,
      preview.scrollHeight - preview.clientHeight,
    ];
    points = [[0, 0]];
    const origin = preview.getBoundingClientRect().top - preview.scrollTop;
    const doc = view.state.doc;
    for (const block of article.querySelectorAll<HTMLElement>("[data-source-line]")) {
      const line = Number(block.dataset.sourceLine);
      if (line > doc.lines) continue;
      const x = view.lineBlockAt(doc.line(line).from).top;
      const y = block.getBoundingClientRect().top - origin;
      const last = points[points.length - 1];
      // Nested blocks may start on the same line. Keep the mapping invertible.
      if (x > last[0] && y > last[1] && x < end[0] && y < end[1])
        points.push([x, y]);
    }
    points.push(end);
  }

  function align() {
    const other = 1 - driver;
    const target = panes[other];
    const top = panes[driver].scrollTop;
    const end = points[points.length - 1];
    if (!end[driver] || !end[other]) return;
    let i = 1;
    while (i < points.length - 1 && points[i][driver] < top) i++;
    const a = points[i - 1], b = points[i];
    const ratio = (top - a[driver]) / (b[driver] - a[driver]);
    target.scrollTop = a[other] + ratio * (b[other] - a[other]);
    // Ignore the reflected event at Chromium's rounded position.
    expected[other] = target.scrollTop;
  }

  function scroll(event: Event) {
    const index = event.target === panes[0] ? 0 : 1;
    if (expected[index] === panes[index].scrollTop) return;
    expected[index] = undefined;
    driver = index;
    align();
  }

  const observer = new ResizeObserver(() => {
    measure();
    align();
  });
  for (const el of [...panes, view.contentDOM, article]) observer.observe(el);
  measure();
  align();
  for (const pane of panes) pane.addEventListener("scroll", scroll);
  return () => {
    observer.disconnect();
    for (const pane of panes) pane.removeEventListener("scroll", scroll);
  };
}
