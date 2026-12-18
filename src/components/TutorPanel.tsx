'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';

const MAX_CHARS = 500;

/** The learner-facing message for each non-OK answer from /api/tutor. */
export function tutorMessage(status: number, body: { error?: string }): string {
  if (status === 429 && body.error === 'daily_limit') {
    return 'You have used today’s tutor questions. The limit resets at midnight UTC.';
  }
  if (status === 429) return 'The tutor has reached its limit for today for everyone. Try again tomorrow.';
  if (status === 503) return 'The tutor is busy or unavailable right now. Try again in a moment.';
  if (status === 422) return 'The tutor cannot answer that one. Try another wording, or read the section it points to.';
  if (status === 400) return 'Ask a question of at least three characters.';
  return 'Something went wrong while asking the tutor. Try again.';
}

/** Ask one question about this lesson. Renders nothing unless the server reports the tutor as enabled. */
export function TutorPanel({ lessonId }: { lessonId: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const headingId = useId();
  const fieldId = useId();

  useEffect(() => {
    let active = true;
    fetch('/api/tutor', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ enabled?: boolean }>) : { enabled: false }))
      .then((d) => active && setEnabled(d.enabled === true))
      .catch(() => active && setEnabled(false));
    return () => {
      active = false;
    };
  }, []);

  if (enabled !== true) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (busy || text.length < 3) return;
    setBusy(true);
    setAnswer(null);
    setNotice('');
    try {
      const res = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lessonId, question: text }),
      });
      const body = (await res.json().catch(() => ({}))) as { answer?: string; truncated?: boolean; error?: string };
      if (res.ok && body.answer) {
        setAnswer(body.answer);
        setNotice(body.truncated ? 'The answer was cut short. Try a narrower question.' : '');
      } else {
        setNotice(tutorMessage(res.status, body));
      }
    } catch {
      setNotice('The tutor could not be reached. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={headingId} style={{ marginTop: 32 }} className="tutor">
      <h2 id={headingId} style={{ fontSize: '1.2rem', fontWeight: 600 }}>Ask the tutor</h2>
      <p className="meta" style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
        Answers come from an AI model, use only this lesson, and can be wrong. Check them against the text.
      </p>
      <form onSubmit={submit}>
        <label htmlFor={fieldId} className="meta" style={{ display: 'block', marginBottom: 6 }}>
          Your question about this lesson
        </label>
        <textarea
          id={fieldId}
          value={question}
          maxLength={MAX_CHARS}
          onChange={(e) => setQuestion(e.target.value)}
          style={{ width: '100%', minHeight: 80, padding: 10, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--fg)', font: 'inherit' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <span className="meta" style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{question.length} / {MAX_CHARS}</span>
          <button type="submit" className="btn" disabled={busy || question.trim().length < 3}>
            {busy ? 'Asking…' : 'Ask'}
          </button>
        </div>
      </form>
      <div role="status" aria-live="polite" style={{ marginTop: 12 }}>
        {notice && <p className="meta" style={{ color: 'var(--muted)' }}>{notice}</p>}
        {answer && <p style={{ whiteSpace: 'pre-wrap' }}>{answer}</p>}
      </div>
    </section>
  );
}
