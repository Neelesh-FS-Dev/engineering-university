'use client';

import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useState } from 'react';
import { ORDER_STEPS, simulateOrderSaga, type SimulationOutput, type StepStatus } from '@/lib/saga-lab';

const CHOICES = [
  { label: 'Every step succeeds', failAt: null, compensationFails: false },
  { label: 'Shipment fails: earlier steps are undone', failAt: 'Create shipment', compensationFails: false },
  { label: 'Shipment fails and one undo fails', failAt: 'Create shipment', compensationFails: true },
] as const;

const COLOUR: Record<StepStatus, string> = {
  pending: '#8a8a85',
  done: '#1f7a4d',
  compensated: '#b7791f',
  failed: '#b42318',
  stuck: '#7a3ea8',
};

const WORDS: Record<StepStatus, string> = {
  pending: 'not reached',
  done: 'done',
  compensated: 'undone',
  failed: 'failed',
  stuck: 'undo failed: a person must act',
};

/**
 * The order saga, run by the repository's runSaga. The diagram is coloured from the log of what
 * each step did. This is an educational model in memory: no payment or shipping service is called.
 */
export function SagaLab() {
  const [choice, setChoice] = useState(0);
  const [out, setOut] = useState<SimulationOutput | null>(null);

  async function run(i: number) {
    setChoice(i);
    const c = CHOICES[i]!;
    setOut(await simulateOrderSaga({ failAt: c.failAt, compensationFails: c.compensationFails }));
  }

  const statuses = out?.statuses;
  const nodes: Node[] = ORDER_STEPS.map((step, i) => {
    const status: StepStatus | undefined = statuses?.[step];
    const colour = status ? COLOUR[status] : COLOUR.pending;
    return {
      id: step,
      position: { x: i * 220, y: 20 },
      data: {
        label: (
          <span style={{ display: 'block', textAlign: 'center' }}>
            <strong>{step}</strong>
            <br />
            <span style={{ fontSize: '0.8rem' }}>{status ? WORDS[status] : 'ready'}</span>
          </span>
        ),
      },
      style: { border: `2px solid ${colour}`, borderRadius: 8, padding: 8, width: 180, background: 'var(--surface)', color: 'var(--fg)' },
      draggable: false,
      selectable: false,
    };
  });
  const edges: Edge[] = ORDER_STEPS.slice(1).map((step, i) => ({
    id: `e-${i}`,
    source: ORDER_STEPS[i]!,
    target: step,
  }));

  return (
    <section aria-labelledby="saga-lab-title" style={{ marginTop: 32 }}>
      <h2 id="saga-lab-title" style={{ fontSize: '1.2rem', fontWeight: 600 }}>Order saga simulator</h2>
      <p className="meta" style={{ color: 'var(--muted)' }}>
        Educational model. It runs the repository’s saga code in memory and calls no payment or shipping service.
        Use it to see the order in which steps are undone.
      </p>
      <div role="group" aria-label="Scenario" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0' }}>
        {CHOICES.map((c, i) => (
          <button key={c.label} type="button" className="btn" aria-pressed={choice === i && out !== null} onClick={() => run(i)}>
            {c.label}
          </button>
        ))}
      </div>
      <div style={{ height: 180, border: '1px solid var(--line)', borderRadius: 12, background: 'var(--bg)' }}>
        <ReactFlow nodes={nodes} edges={edges} fitView nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} proOptions={{ hideAttribution: true }}>
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {out ? (
        <div role="status" style={{ marginTop: 12 }}>
          <p>
            Result: <strong>{out.result.status}</strong>
            {'failedStep' in out.result ? ` at “${out.result.failedStep}”` : ''}.
          </p>
          <ol className="meta" style={{ paddingLeft: '1.2em' }}>
            {out.log.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="meta" style={{ marginTop: 12 }}>Choose a scenario to run the saga.</p>
      )}
    </section>
  );
}
