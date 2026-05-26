import { describe, it, expect } from 'vitest';
import { setup, call } from './_helpers.js';
import { registerQueryTool } from '../../../src/tools/query.js';

describe('query tool', () => {
  it('builds a Query from the JSON spec and forwards it to client.runQuery', async () => {
    const { server, client } = setup(registerQueryTool);
    let captured: unknown = undefined;
    client.runQuery = <T = unknown>(q: unknown): Promise<T> => {
      captured = q;
      return Promise.resolve([{ x: 1 }] as unknown as T);
    };
    const r = await call(server, 'query', {
      query: { table: 'transactions', filter: { amount: { $lt: 0 } } },
    });
    expect(r.isError).toBeFalsy();
    // The tool must hand the SDK a Query instance — `api.aqlQuery` calls
    // `.serialize()` on its argument, so a plain object would crash.
    expect(captured).toBeDefined();
    expect(typeof (captured as { serialize?: unknown }).serialize).toBe('function');
    const state = (
      captured as { serialize: () => { table: string; filterExpressions: unknown[] } }
    ).serialize();
    expect(state.table).toBe('transactions');
    expect(state.filterExpressions).toEqual([{ amount: { $lt: 0 } }]);
    expect(r.content[0]?.text).toContain('"x"');
  });

  it('stringifies the query result as pretty JSON', async () => {
    const { server, client } = setup(registerQueryTool);
    client.runQuery = <T = unknown>(): Promise<T> =>
      Promise.resolve([{ name: 'row1' }, { name: 'row2' }] as unknown as T);
    const r = await call(server, 'query', { query: { table: 'transactions' } });
    expect(r.isError).toBeFalsy();
    const text = r.content[0]?.text ?? '';
    const parsed = JSON.parse(text) as Array<{ name: string }>;
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.name).toBe('row1');
    // Pretty-printed: contains a newline.
    expect(text).toContain('\n');
  });

  it('returns an error for invalid input (missing table)', async () => {
    const { server, client } = setup(registerQueryTool);
    client.runQuery = <T = unknown>(): Promise<T> => Promise.resolve([] as unknown as T);
    const r = await call(server, 'query', { query: { filter: {} } });
    expect(r.isError).toBe(true);
    expect(r.content[0]?.text ?? '').toMatch(/table/);
  });
});
