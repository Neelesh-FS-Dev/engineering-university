'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { createBrowserSupabase } from '@/lib/supabase-browser';
import { syncWithCloud } from '@/lib/sync-client';

type Phase = 'checking' | 'unconfigured' | 'signed-out' | 'link-sent' | 'signed-in';

/**
 * Sign in with an email link, then keep progress, bookmarks and notes in step with the account.
 * Without the public Supabase settings the panel only says so; the site keeps working in this browser.
 */
export function SyncPanel() {
  const clientRef = useRef<SupabaseClient | null>(null);
  const [phase, setPhase] = useState<Phase>('checking');
  const [email, setEmail] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const client = createBrowserSupabase();
    if (!client) {
      setPhase('unconfigured');
      return;
    }
    clientRef.current = client;
    let active = true;
    client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setPhase(data.session ? 'signed-in' : 'signed-out');
      if (data.session) void runSync(client, data.session);
    });
    const { data: listener } = client.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      setSession(next);
      setPhase(next ? 'signed-in' : 'signed-out');
      if (event === 'SIGNED_IN' && next) void runSync(client, next);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function runSync(client: SupabaseClient, current: Session) {
    setBusy(true);
    try {
      const result = await syncWithCloud(client, current.user.id);
      setMessage(`Synced. ${result.pulled} lesson${result.pulled === 1 ? '' : 's'} from your account, ${result.pushed} sent from this browser.`);
    } catch {
      setMessage('Sync did not finish. Your progress is still saved in this browser; try Sync now again.');
    } finally {
      setBusy(false);
    }
  }

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = clientRef.current;
    if (!client || !email.trim()) return;
    setBusy(true);
    setMessage('');
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    setBusy(false);
    if (error) setMessage('The sign-in link could not be sent. Check the address and try again.');
    else setPhase('link-sent');
  }

  async function signOut() {
    await clientRef.current?.auth.signOut();
    setMessage('Signed out. Progress stays in this browser.');
  }

  return (
    <section aria-labelledby="sync-heading" style={{ marginTop: 32 }}>
      <h2 id="sync-heading" style={{ fontSize: '1.1rem', fontWeight: 600 }}>Sync across devices</h2>
      {phase === 'checking' && <p className="meta">Checking your account…</p>}
      {phase === 'unconfigured' && (
        <p className="meta" style={{ color: 'var(--muted)' }}>
          Cloud sync is not set up on this deployment. Progress, bookmarks and notes stay in this browser.
        </p>
      )}
      {phase === 'signed-out' && (
        <form onSubmit={sendLink} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <label className="meta" style={{ display: 'grid', gap: 4 }}>
            Email for a sign-in link
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="search-input" style={{ marginBottom: 0, minWidth: 240 }} />
          </label>
          <button type="submit" className="btn" disabled={busy}>Send sign-in link</button>
        </form>
      )}
      {phase === 'link-sent' && <p>Check your email and open the sign-in link on this device.</p>}
      {phase === 'signed-in' && session && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="meta">Signed in.</span>
          <button type="button" className="btn" disabled={busy} onClick={() => clientRef.current && runSync(clientRef.current, session)}>
            {busy ? 'Syncing…' : 'Sync now'}
          </button>
          <button type="button" className="btn" onClick={signOut}>Sign out</button>
        </div>
      )}
      <p role="status" className="meta" style={{ marginTop: 10 }}>{message}</p>
    </section>
  );
}
