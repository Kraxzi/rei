import type { Env } from '../env.js';
import { nowIso } from '../lib/util.js';
import type { Deps, QueuedJob } from './discovery.js';

/**
 * Free tier: 10 000 queue operations per day; a message costs ~3 (write, read, delete) plus retries.
 * Detail pages may use only part of the day so scans, audits and analysis always get through.
 * Dropped jobs are not lost: the next scan or cron run selects the same work again.
 */
export const DAILY_MESSAGE_BUDGET = 2_800;
export const LISTING_SHARE = 0.75;

/** Keeps jobs in caller's priority order within today's remaining budget; records what was sent. */
export async function withinBudget(env: Env, jobs: QueuedJob[]): Promise<QueuedJob[]> {
  if (!jobs.length) return jobs;
  const day = nowIso().slice(0, 10);
  const used = (await env.DB.prepare('SELECT sent FROM queue_budget WHERE day = ?1').bind(day).first<number>('sent')) ?? 0;
  const listingCap = Math.floor(DAILY_MESSAGE_BUDGET * LISTING_SHARE);
  const accepted: QueuedJob[] = [];
  for (const j of jobs) {
    const cap = j.type === 'listing' ? listingCap : DAILY_MESSAGE_BUDGET;
    if (used + accepted.length < cap) accepted.push(j);
  }
  await env.DB.prepare(
    `INSERT INTO queue_budget (day, sent, dropped) VALUES (?1, ?2, ?3)
     ON CONFLICT(day) DO UPDATE SET sent = sent + ?2, dropped = dropped + ?3`,
  ).bind(day, accepted.length, jobs.length - accepted.length).run();
  return accepted;
}

/** Real dependencies: global fetch and the Cloudflare queue (budgeted). */
export function depsFor(env: Env): Deps {
  return {
    fetch: (input, init) => fetch(input, init),
    enqueue: async (jobs: QueuedJob[]) => {
      const ok = await withinBudget(env, jobs);
      const msgs = ok.map(({ delaySeconds, ...body }) => ({ body, ...(delaySeconds ? { delaySeconds: Math.min(delaySeconds, 43_200) } : {}) }));
      for (let i = 0; i < msgs.length; i += 100) await env.JOBS.sendBatch(msgs.slice(i, i + 100));
    },
  };
}
