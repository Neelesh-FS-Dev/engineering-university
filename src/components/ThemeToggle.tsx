'use client';

import { useEffect, useState } from 'react';
import { KEYS, writeJson } from '@/lib/storage';

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.getAttribute('data-theme') === 'dark');
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    writeJson(KEYS.theme, next ? 'dark' : 'light');
  }

  return (
    <button type="button" className="btn" onClick={toggle} aria-pressed={dark}>
      {dark ? 'Light theme' : 'Dark theme'}
    </button>
  );
}
