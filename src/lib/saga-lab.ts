import { runSaga, type SagaResult } from '@/lib/saga';

/**
 * The order saga from the lab, run with the repository's own runSaga. Each step logs what it did,
 * so the labs page can colour the diagram from the log instead of from a second copy of the logic.
 */
export const ORDER_STEPS = ['Reserve stock', 'Charge payment', 'Create shipment'] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];

export type StepStatus = 'pending' | 'done' | 'compensated' | 'failed' | 'stuck';

export type SimulationOptions = {
  /** The step whose action throws. `null` runs the saga to the end. */
  failAt: OrderStep | null;
  /** When true, the compensation of the first finished step throws, which ends the saga for a person to fix. */
  compensationFails: boolean;
};

export type SimulationOutput = {
  result: SagaResult;
  statuses: Record<OrderStep, StepStatus>;
  log: string[];
};

export async function simulateOrderSaga(options: SimulationOptions): Promise<SimulationOutput> {
  const log: string[] = [];
  const steps = ORDER_STEPS.map((name) => ({
    name,
    action: async () => {
      if (options.failAt === name) {
        log.push(`fail: ${name}`);
        throw new Error(`${name} was rejected`);
      }
      log.push(`do: ${name}`);
    },
    compensate: async () => {
      if (options.compensationFails && log.some((l) => l === `do: ${name}`) && isFirstFinished(log, name)) {
        log.push(`undo failed: ${name}`);
        throw new Error(`could not undo ${name}`);
      }
      log.push(`undo: ${name}`);
    },
  }));

  const result = await runSaga(steps, {});
  return { result, statuses: statusesFrom(log), log };
}

/** The step that finished first among the steps that completed. Compensation starts from it. */
function isFirstFinished(log: string[], name: OrderStep): boolean {
  const done = log.filter((l) => l.startsWith('do: ')).map((l) => l.slice(4) as OrderStep);
  const lastDone = done[done.length - 1];
  return lastDone === name;
}

export function statusesFrom(log: string[]): Record<OrderStep, StepStatus> {
  const out = Object.fromEntries(ORDER_STEPS.map((s) => [s, 'pending'])) as Record<OrderStep, StepStatus>;
  for (const step of ORDER_STEPS) {
    if (log.includes(`do: ${step}`)) out[step] = 'done';
    if (log.includes(`undo: ${step}`)) out[step] = 'compensated';
    if (log.includes(`fail: ${step}`)) out[step] = 'failed';
    if (log.includes(`undo failed: ${step}`)) out[step] = 'stuck';
  }
  return out;
}
