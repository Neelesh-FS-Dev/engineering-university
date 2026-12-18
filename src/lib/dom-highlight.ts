/**
 * DOM side of highlights. Offsets count the text nodes of the lesson article in document order.
 * Diagrams are left out of the count on purpose: a Mermaid diagram replaces its source after the
 * page loads, and that must not move the offsets of highlights saved earlier.
 */
const SKIP = '.mermaid-figure, pre.mermaid-src';

function skipped(node: Node): boolean {
  return node.parentElement?.closest(SKIP) != null;
}

export function textNodes(root: HTMLElement): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (skipped(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const out: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text);
  return out;
}

export function plainText(root: HTMLElement): string {
  return textNodes(root).map((t) => t.data).join('');
}

/** The character offset of a DOM boundary point, counted over the article's text nodes. */
export function offsetAt(root: HTMLElement, container: Node, offset: number): number {
  const probe = document.createRange();
  probe.setStart(container, offset);
  probe.collapse(true);
  let acc = 0;
  for (const node of textNodes(root)) {
    if (node === container) return acc + offset;
    if (probe.comparePoint(node, 0) >= 0) return acc;
    acc += node.data.length;
  }
  return acc;
}

/** The current selection as a text range over the article, or null when it is empty or outside it. */
export function selectionOffsets(root: HTMLElement): { start: number; end: number; text: string } | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const start = offsetAt(root, range.startContainer, range.startOffset);
  const end = offsetAt(root, range.endContainer, range.endOffset);
  if (end <= start) return null;
  return { start, end, text: plainText(root).slice(start, end) };
}

export function clearMarks(root: HTMLElement): void {
  for (const mark of Array.from(root.querySelectorAll('mark.hl'))) {
    mark.parentNode?.replaceChild(document.createTextNode(mark.textContent ?? ''), mark);
  }
  root.normalize();
}

function wrapRange(root: HTMLElement, start: number, end: number): void {
  let pos = 0;
  for (const node of textNodes(root)) {
    const nodeStart = pos;
    const nodeEnd = pos + node.data.length;
    pos = nodeEnd;
    if (nodeEnd <= start || nodeStart >= end || !node.parentNode) continue;
    const from = Math.max(start, nodeStart) - nodeStart;
    const to = Math.min(end, nodeEnd) - nodeStart;
    let target: Text = node;
    if (to < target.data.length) target.splitText(to);
    if (from > 0) target = target.splitText(from);
    const mark = document.createElement('mark');
    mark.className = 'hl';
    mark.dataset.hlStart = String(start);
    target.parentNode?.insertBefore(mark, target);
    mark.appendChild(target);
  }
}

/** Replace the marks on the page with exactly these ranges. */
export function applyHighlights(root: HTMLElement, ranges: { start: number; end: number }[]): void {
  clearMarks(root);
  for (const r of ranges) wrapRange(root, r.start, r.end);
}
