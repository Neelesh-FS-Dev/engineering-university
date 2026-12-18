'use client';

import { useEffect } from 'react';

let counter = 0;

/**
 * Draws Mermaid diagrams in the lesson article. The server renders each diagram's source as a
 * `pre.mermaid-src`, so the text is readable before this runs and if the drawing fails. Mermaid is
 * loaded only on pages that contain a diagram.
 */
export function MermaidDiagrams() {
  useEffect(() => {
    const sources = Array.from(document.querySelectorAll<HTMLElement>('.prose pre.mermaid-src'));
    if (sources.length === 0) return;
    let cancelled = false;

    (async () => {
      const { default: mermaid } = await import('mermaid');
      if (cancelled) return;
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'default' });

      for (const pre of sources) {
        const code = pre.textContent ?? '';
        const id = `eu-mermaid-${++counter}`;
        try {
          const { svg } = await mermaid.render(id, code);
          if (cancelled || !pre.isConnected) continue;
          const figure = document.createElement('figure');
          figure.className = 'mermaid-figure';
          figure.setAttribute('role', 'group');
          figure.setAttribute('aria-label', 'Diagram');
          figure.innerHTML = svg;
          const drawn = figure.querySelector('svg');
          if (drawn) {
            drawn.setAttribute('role', 'img');
            drawn.setAttribute('aria-label', 'Diagram. The source is in the disclosure below the drawing.');
          }
          const details = document.createElement('details');
          details.className = 'mermaid-details';
          const summary = document.createElement('summary');
          summary.textContent = 'Diagram source';
          const source = document.createElement('pre');
          source.className = 'mermaid-source-text';
          source.textContent = code;
          details.append(summary, source);
          figure.append(details);
          pre.replaceWith(figure);
        } catch {
          // Leave the readable source in place and mark it, so the failure is visible.
          pre.dataset.state = 'error';
        }
      }
      window.dispatchEvent(new Event('eu-diagrams-ready'));
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
