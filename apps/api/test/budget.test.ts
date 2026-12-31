import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env.js';
import { DAILY_MESSAGE_BUDGET, depsFor, LISTING_SHARE } from '../src/sources/deps.js';
import type { QueuedJob } from '../src/sources/discovery.js';
import { createTestD1, createTestQueue } from './d1-shim.js';

describe('daily queue budget', () => {
  it('caps detail pages first, keeps room for scans and analysis, remembers usage', async () => {
    const q = createTestQueue<unknown>();
    const env = { DB: createTestD1(), ENVIRONMENT: 'test', JOBS: q.queue } as Env;
    const deps = depsFor(env);
    const listingCap = Math.floor(DAILY_MESSAGE_BUDGET * LISTING_SHARE);
    const listings: QueuedJob[] = Array.from({ length: listingCap + 50 }, (_, i) => ({ type: 'listing', sourceId: 's', url: `https://a.test/${i}` }));
    await deps.enqueue(listings);
    expect(q.messages).toHaveLength(listingCap);

    await deps.enqueue([{ type: 'listing', sourceId: 's', url: 'https://a.test/x' }, { type: 'scan', sourceId: 's' }]);
    expect(q.messages).toHaveLength(listingCap + 1);
    expect(q.messages.at(-1)).toMatchObject({ type: 'scan' });

    await deps.enqueue(Array.from({ length: DAILY_MESSAGE_BUDGET }, () => ({ type: 'analyze' as const, propertyId: 'p' })));
    expect(q.messages).toHaveLength(DAILY_MESSAGE_BUDGET);
    const row = await env.DB.prepare('SELECT sent, dropped FROM queue_budget').first<{ sent: number; dropped: number }>();
    expect(row!.sent).toBe(DAILY_MESSAGE_BUDGET);
    expect(row!.dropped).toBe(50 + 1 + (DAILY_MESSAGE_BUDGET - (DAILY_MESSAGE_BUDGET - listingCap - 1)));
  });
});
