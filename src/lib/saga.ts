/**
 * Orchestrated saga: run steps in order. If a step fails, run the compensations of the steps that
 * already succeeded, in reverse order. A failing compensation is recorded and stops the saga, because
 * the system then needs a human or a repair job, not another automatic retry.
 */
export type SagaStep<C> = {
  name: string;
  action: (ctx: C) => Promise<void>;
  compensate: (ctx: C) => Promise<void>;
};

export type SagaResult =
  | { status: 'completed' }
  | { status: 'compensated'; failedStep: string; error: string }
  | { status: 'needs-intervention'; failedStep: string; error: string; compensationFailedAt: string };

export async function runSaga<C>(steps: SagaStep<C>[], ctx: C): Promise<SagaResult> {
  const done: SagaStep<C>[] = [];
  for (const step of steps) {
    try {
      await step.action(ctx);
      done.push(step);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      for (const finished of done.reverse()) {
        try {
          await finished.compensate(ctx);
        } catch {
          return { status: 'needs-intervention', failedStep: step.name, error, compensationFailedAt: finished.name };
        }
      }
      return { status: 'compensated', failedStep: step.name, error };
    }
  }
  return { status: 'completed' };
}
