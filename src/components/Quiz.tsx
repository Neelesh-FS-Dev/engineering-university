'use client';

import { useState } from 'react';
import type { QuizItem } from '@/content/schema';

export function Quiz({ items }: { items: QuizItem[] }) {
  const [picked, setPicked] = useState<Record<number, number>>({});

  if (items.length === 0) return null;
  const score = items.filter((q, i) => picked[i] === q.answer).length;
  const answered = Object.keys(picked).length;

  return (
    <section aria-labelledby="quiz-heading" style={{ marginTop: 32 }}>
      <h2 id="quiz-heading" style={{ fontSize: '1.2rem', fontWeight: 600 }}>Check your understanding</h2>
      {items.map((q, i) => {
        const choice = picked[i];
        return (
          <fieldset key={i} style={{ border: 0, padding: 0, margin: '16px 0' }}>
            <legend style={{ fontWeight: 550, marginBottom: 8 }}>{i + 1}. {q.question}</legend>
            {q.options.map((opt, j) => {
              const isAnswer = j === q.answer;
              const label =
                choice === undefined ? '' : isAnswer ? ' (correct)' : j === choice ? ' (not quite)' : '';
              return (
                <div key={j} style={{ margin: '4px 0' }}>
                  <button
                    type="button"
                    className="btn"
                    aria-pressed={choice === j}
                    disabled={choice !== undefined}
                    style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left' }}
                    onClick={() => setPicked((p) => ({ ...p, [i]: j }))}
                  >
                    {opt}{label}
                  </button>
                </div>
              );
            })}
            {choice !== undefined && (
              <p className="meta" style={{ fontSize: '0.9rem', color: 'var(--muted)', marginTop: 6 }}>{q.explanation}</p>
            )}
          </fieldset>
        );
      })}
      {answered === items.length && (
        <p role="status" style={{ fontWeight: 550 }}>Score: {score} / {items.length}</p>
      )}
    </section>
  );
}
