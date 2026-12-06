import type { Connector, SourceResult } from '@vero/connectors';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppDeps } from '../src/deps';
import { lookupSafely } from '../src/modules/scans/pipeline';

const deps = { now: () => new Date('2026-12-05T00:00:00Z'), config: { connectorTimeoutMs: 20_000, scanLeaseSeconds: 300 } } as unknown as AppDeps;

const answer: SourceResult = {
  connector: 'test.slow',
  status: 'not_found',
  facts: [],
  provenance: { sourceUrl: '', retrievedAt: '2026-12-05T00:00:00Z', rawHash: '', sourceName: 'a slow source', method: 'official_list' },
  matchConfidence: 0,
};

function slowSource(afterMs: number, maxWaitMs?: number): Connector {
  return {
    id: 'test.slow',
    jurisdictions: ['*'],
    capabilities: [],
    factPrefix: 'test.slow',
    sourceName: 'a slow source',
    ...(maxWaitMs ? { maxWaitMs } : {}),
    lookup: () => new Promise((resolve) => setTimeout(() => resolve(answer), afterMs)),
  };
}

async function ask(connector: Connector, advanceMs: number): Promise<SourceResult> {
  const pending = lookupSafely(deps, connector, { name: 'Kestrel Pay UK Ltd', jurisdiction: 'GB' });
  await vi.advanceTimersByTimeAsync(advanceMs);
  return pending;
}

describe('how long a scan waits for a source', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives an ordinary source the usual limit', async () => {
    vi.useFakeTimers();
    expect((await ask(slowSource(90_000), 90_000)).status).toBe('error');
  });

  it('waits longer for a source that says it needs it', async () => {
    vi.useFakeTimers();
    expect((await ask(slowSource(90_000, 180_000), 90_000)).status).toBe('not_found');
  });

  it('never waits past the time the scan is held for', async () => {
    vi.useFakeTimers();
    expect((await ask(slowSource(290_000, 600_000), 290_000)).status).toBe('error');
  });
});
