'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

/** Registers the service worker. Only in production builds, so development does not serve stale pages. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);
  return null;
}

/** Tells the learner when the network has gone, and where the saved lessons are. */
export function OnlineBanner() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  if (online) return null;
  return (
    <div role="status" className="offline-banner">
      You are offline. Lessons you have opened are in your <Link href="/offline">offline library</Link>.
    </div>
  );
}
