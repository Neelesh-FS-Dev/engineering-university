'use client';

import katex from 'katex';
import { useState, type ReactNode } from 'react';
import { amdahlSpeedup, backoffWindow, dailyToPeakPerSecond, downtimeBudget, littlesLaw, poolSize } from '@/lib/labs';

/** Renders a formula with KaTeX. The output includes MathML, which screen readers use. */
function Formula({ tex }: { tex: string }) {
  return (
    <div
      className="formula"
      style={{ margin: '8px 0 14px', overflowX: 'auto' }}
      dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { throwOnError: false, displayMode: true }) }}
    />
  );
}

function Field({ id, label, value, onChange, step = 'any' }: { id: string; label: string; value: string; onChange: (v: string) => void; step?: string }) {
  return (
    <label htmlFor={id} style={{ display: 'block', marginBottom: 10 }}>
      <span className="meta" style={{ display: 'block', marginBottom: 4 }}>{label}</span>
      <input id={id} type="number" inputMode="decimal" step={step} value={value} onChange={(e) => onChange(e.target.value)} className="search-input" style={{ marginBottom: 0, maxWidth: 220 }} />
    </label>
  );
}

function Calculator({ id, title, tex, children }: { id: string; title: string; tex: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 20, background: 'var(--surface)' }}>
      <h2 id={`${id}-title`} style={{ fontSize: '1.1rem', fontWeight: 600, marginTop: 0 }}>{title}</h2>
      <Formula tex={tex} />
      {children}
    </section>
  );
}

/** Runs a calculation and shows its result, or the reason the inputs cannot be used. */
function Result({ run }: { run: () => ReactNode }) {
  try {
    return <div role="status" className="meta" style={{ fontSize: '1rem', color: 'var(--fg)' }}>{run()}</div>;
  } catch (error) {
    return <p role="alert" className="meta">{error instanceof Error ? error.message : 'Check the inputs.'}</p>;
  }
}

const fmt = (n: number, digits = 1) => (Number.isFinite(n) ? n.toLocaleString('en-GB', { maximumFractionDigits: digits }) : '—');

export function Calculators() {
  const [rps, setRps] = useState('200');
  const [latency, setLatency] = useState('0.05');
  const [headroom, setHeadroom] = useState('1.5');

  const [p, setP] = useState('0.9');
  const [cores, setCores] = useState('8');

  const [avail, setAvail] = useState('99.9');

  const [base, setBase] = useState('100');
  const [cap, setCap] = useState('5000');
  const [attempt, setAttempt] = useState('3');

  const [daily, setDaily] = useState('50000000');
  const [peak, setPeak] = useState('3');

  const n = (s: string) => Number(s);

  return (
    <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', margin: '24px 0' }}>
      <Calculator id="little" title="Little’s law and pool size" tex="L = \lambda W">
        <Field id="little-rps" label="Requests per second (λ)" value={rps} onChange={setRps} />
        <Field id="little-latency" label="Seconds in the system (W)" value={latency} onChange={setLatency} />
        <Field id="little-headroom" label="Headroom factor" value={headroom} onChange={setHeadroom} />
        <Result run={() => `${fmt(littlesLaw(n(rps), n(latency)), 2)} requests in flight on average; a pool of ${poolSize(n(rps), n(latency), n(headroom))} connections with that headroom.`} />
      </Calculator>

      <Calculator id="amdahl" title="Amdahl’s law" tex="S(n) = \dfrac{1}{(1-p) + p/n}">
        <Field id="amdahl-p" label="Parallel fraction p (0 to 1)" value={p} onChange={setP} step="0.01" />
        <Field id="amdahl-n" label="Cores n" value={cores} onChange={setCores} step="1" />
        <Result run={() => `Speedup ${fmt(amdahlSpeedup(n(p), n(cores)), 2)}× on ${cores} cores. The serial part caps it at ${fmt(1 / (1 - n(p)), 1)}× however many cores you add.`} />
      </Calculator>

      <Calculator id="avail" title="Downtime budget" tex="D = (1 - A)\times T">
        <Field id="avail-a" label="Availability target, percent" value={avail} onChange={setAvail} step="0.01" />
        <Result run={() => {
          const b = downtimeBudget(n(avail));
          return `About ${fmt(b.perMonthMinutes, 1)} minutes of downtime a month, or ${fmt(b.perYearMinutes, 0)} minutes a year.`;
        }} />
      </Calculator>

      <Calculator id="backoff" title="Retry backoff with full jitter" tex="\text{delay} \sim U\bigl(0,\ \min(\text{cap},\ \text{base}\cdot 2^{k})\bigr)">
        <Field id="backoff-base" label="Base (ms)" value={base} onChange={setBase} step="1" />
        <Field id="backoff-cap" label="Cap (ms)" value={cap} onChange={setCap} step="1" />
        <Field id="backoff-k" label="Retry number k (0 is the first retry)" value={attempt} onChange={setAttempt} step="1" />
        <Result run={() => {
          const w = backoffWindow(n(base), n(cap), n(attempt));
          return `The wait is drawn between 0 and ${fmt(w.ceilingMs, 0)} ms; the average wait is ${fmt(w.meanMs, 0)} ms.`;
        }} />
      </Calculator>

      <Calculator id="capacity" title="Daily volume to peak rate" tex="\text{peak} = \dfrac{\text{requests per day}}{86\,400}\times f">
        <Field id="cap-daily" label="Requests per day" value={daily} onChange={setDaily} step="1" />
        <Field id="cap-peak" label="Peak-to-average factor f" value={peak} onChange={setPeak} step="0.1" />
        <Result run={() => {
          const r = dailyToPeakPerSecond(n(daily), n(peak));
          return `Average ${fmt(r.average, 1)} requests a second; plan for a peak of about ${fmt(r.peak, 1)}.`;
        }} />
      </Calculator>
    </div>
  );
}
