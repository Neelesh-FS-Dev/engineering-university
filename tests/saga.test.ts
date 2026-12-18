import { describe, expect, it } from 'vitest';
import { runSaga, type SagaStep } from '@/lib/saga';

type Ctx = { log: string[] };

function step(name: string, opts: { failAction?: boolean; failCompensate?: boolean } = {}): SagaStep<Ctx> {
  return {
    name,
    action: async (ctx) => {
      if (opts.failAction) throw new Error(`${name} rejected`);
      ctx.log.push(`do:${name}`);
    },
    compensate: async (ctx) => {
      if (opts.failCompensate) throw new Error(`${name} undo failed`);
      ctx.log.push(`undo:${name}`);
    },
  };
}

describe('runSaga', () => {
  it('completes when every step succeeds', async () => {
    const ctx = { log: [] as string[] };
    const result = await runSaga([step('reserve'), step('charge'), step('ship')], ctx);
    expect(result).toEqual({ status: 'completed' });
    expect(ctx.log).toEqual(['do:reserve', 'do:charge', 'do:ship']);
  });

  it('compensates completed steps in reverse order when a later step fails', async () => {
    const ctx = { log: [] as string[] };
    const result = await runSaga([step('reserve'), step('charge'), step('ship', { failAction: true })], ctx);
    expect(result).toEqual({ status: 'compensated', failedStep: 'ship', error: 'ship rejected' });
    expect(ctx.log).toEqual(['do:reserve', 'do:charge', 'undo:charge', 'undo:reserve']);
  });

  it('does not compensate the failing step itself', async () => {
    const ctx = { log: [] as string[] };
    await runSaga([step('reserve', { failAction: true })], ctx);
    expect(ctx.log).toEqual([]);
  });

  it('stops and reports when a compensation fails', async () => {
    const ctx = { log: [] as string[] };
    const result = await runSaga(
      [step('reserve'), step('charge', { failCompensate: true }), step('ship', { failAction: true })],
      ctx,
    );
    expect(result).toEqual({
      status: 'needs-intervention',
      failedStep: 'ship',
      error: 'ship rejected',
      compensationFailedAt: 'charge',
    });
    expect(ctx.log).toEqual(['do:reserve', 'do:charge']); // reserve was not undone: manual repair needed
  });
});
