'use client';

import { useEffect } from 'react';
import { saveLesson } from '@/lib/offline-store';

/**
 * Saves the lesson article to the offline library when it opens. Diagrams are drawn after the page
 * loads, so the article is saved again once MermaidDiagrams reports that they are ready.
 */
export function OfflineSaver({ id, title, moduleTitle, href }: { id: string; title: string; moduleTitle: string; href: string }) {
  useEffect(() => {
    if (!('indexedDB' in window)) return;
    const save = () => {
      const prose = document.querySelector<HTMLElement>('.prose');
      if (!prose) return;
      const clone = prose.cloneNode(true) as HTMLElement;
      // Highlight wrappers are a reader's marks, not part of the article: keep the text, drop the wrapper.
      for (const mark of Array.from(clone.querySelectorAll('mark.hl'))) {
        mark.replaceWith(document.createTextNode(mark.textContent ?? ''));
      }
      saveLesson({ id, title, moduleTitle, href, html: clone.innerHTML, savedAt: new Date().toISOString() }).catch(() => undefined);
    };
    save();
    window.addEventListener('eu-diagrams-ready', save);
    return () => window.removeEventListener('eu-diagrams-ready', save);
  }, [id, title, moduleTitle, href]);
  return null;
}
