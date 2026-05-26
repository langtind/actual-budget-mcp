import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  mkdtempSync,
  // eslint-disable-next-line n/no-unsupported-features/node-builtins -- cpSync is stable since Node 22.3.0; engines >=22.0.0 covers dev/test envs
  cpSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as api from '@actual-app/api';
import { SdkActualClient } from '../../src/client/sdk-client.js';
import { buildQuery } from '../../src/tools/query-builder.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const FIXTURE = join(__dirname, '../fixtures/budget-cache');

// =====================================================================
// Why this test exists: the original `query` tool was shipped with only
// a unit test that mocked `client.runQuery`, so the SDK's `.serialize()`
// requirement was never exercised. A plain JSON spec — the exact shape
// the `actualql-reference` prompt instructs LLMs to produce — crashed
// in production with `query.serialize is not a function`.
//
// This integration test drives the real `api.aqlQuery` path against a
// fixture budget. If `buildQuery` ever stops producing a Query instance
// with the right serialized state, the SDK will reject the call here.
// =====================================================================

describe('integration: query tool path via real SDK (offline mode)', () => {
  let tmp: string;
  let client: SdkActualClient;

  beforeEach(async () => {
    tmp = mkdtempSync(join(tmpdir(), 'actual-int-'));
    cpSync(FIXTURE, tmp, { recursive: true });
    await api.init({ dataDir: tmp });
    const budgets = await api.getBudgets();
    const first = budgets[0];
    if (!first?.id) throw new Error('fixture has no budgets with an id');
    await api.loadBudget(first.id);
    client = Object.create(SdkActualClient.prototype) as SdkActualClient;
    (client as unknown as { initialized: boolean }).initialized = true;
  });

  afterEach(async () => {
    await api.shutdown();
    rmSync(tmp, { recursive: true });
  });

  it('runs a JSON spec end-to-end against the real SDK', async () => {
    // Exact shape an LLM is told to produce via `actualql-reference`.
    const spec = {
      table: 'transactions',
      select: ['id', 'date', 'amount'],
      orderBy: [{ date: 'desc' }],
      limit: 5,
    };
    const result = await client.runQuery<{ data: unknown[] }>(buildQuery(spec));
    expect(result).toBeDefined();
    expect(Array.isArray(result.data)).toBe(true);
  });

  it('supports filter with $and + nested operators', async () => {
    const spec = {
      table: 'transactions',
      filter: {
        $and: [{ amount: { $lt: 0 } }, { date: { $gte: '2026-01-01' } }],
      },
      select: ['id', 'date', 'amount'],
    };
    const result = await client.runQuery<{ data: Array<{ amount: number }> }>(buildQuery(spec));
    expect(Array.isArray(result.data)).toBe(true);
    // Every returned row should satisfy the filter
    for (const row of result.data) {
      expect(row.amount).toBeLessThan(0);
    }
  });

  it('supports calculate (scalar aggregate)', async () => {
    const spec = {
      table: 'transactions',
      filter: { amount: { $lt: 0 } },
      calculate: { $sum: '$amount' },
    };
    const result = await client.runQuery<{ data: number }>(buildQuery(spec));
    // calculate returns a single scalar in `data`
    expect(typeof result.data).toBe('number');
    expect(result.data).toBeLessThanOrEqual(0);
  });

  it('supports groupBy with aggregates', async () => {
    const spec = {
      table: 'transactions',
      filter: { amount: { $lt: 0 } },
      groupBy: ['account.name'],
      select: ['account.name', { total: { $sum: '$amount' } }],
    };
    const result = await client.runQuery<{
      data: Array<{ 'account.name': string; total: number }>;
    }>(buildQuery(spec));
    expect(Array.isArray(result.data)).toBe(true);
  });
});
