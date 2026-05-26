import { describe, it, expect } from 'vitest';
import * as api from '@actual-app/api';
import { buildQuery } from '../../../src/tools/query-builder.js';

describe('buildQuery', () => {
  it('throws when table is missing', () => {
    expect(() => buildQuery({} as unknown)).toThrow(/table/);
  });

  it('throws when input is not an object', () => {
    expect(() => buildQuery('transactions')).toThrow();
    expect(() => buildQuery(null)).toThrow();
  });

  it('accepts a JSON-stringified spec (some clients send strings)', () => {
    const result = buildQuery(
      JSON.stringify({ table: 'transactions', filter: { amount: { $lt: 0 } } }),
    );
    const state = result.serialize();
    expect(state.table).toBe('transactions');
    expect(state.filterExpressions).toEqual([{ amount: { $lt: 0 } }]);
  });

  it('throws a helpful error for malformed JSON strings', () => {
    expect(() => buildQuery('{not json')).toThrow(/not valid JSON/);
  });

  it('passes through a Query instance unchanged', () => {
    const original = api.q('transactions').filter({ amount: { $lt: 0 } });
    const result = buildQuery(original);
    expect(result).toBe(original);
  });

  it('builds a minimal query with just a table', () => {
    const result = buildQuery({ table: 'transactions' });
    const state = result.serialize();
    expect(state.table).toBe('transactions');
    expect(state.filterExpressions).toEqual([]);
    expect(state.selectExpressions).toEqual([]);
  });

  it('applies filter', () => {
    const filter = { amount: { $lt: 0 } };
    const result = buildQuery({ table: 'transactions', filter });
    expect(result.serialize().filterExpressions).toEqual([filter]);
  });

  it('applies select as array', () => {
    const result = buildQuery({
      table: 'transactions',
      select: ['date', 'amount'],
    });
    expect(result.serialize().selectExpressions).toEqual(['date', 'amount']);
  });

  it('applies select as a single string', () => {
    const result = buildQuery({ table: 'transactions', select: 'date' });
    expect(result.serialize().selectExpressions).toEqual(['date']);
  });

  it('applies groupBy as array', () => {
    const result = buildQuery({
      table: 'transactions',
      groupBy: ['category.name'],
    });
    expect(result.serialize().groupExpressions).toEqual(['category.name']);
  });

  it('applies groupBy as a single value', () => {
    const result = buildQuery({
      table: 'transactions',
      groupBy: 'category.name',
    });
    expect(result.serialize().groupExpressions).toEqual(['category.name']);
  });

  it('applies orderBy', () => {
    const result = buildQuery({
      table: 'transactions',
      orderBy: [{ date: 'desc' }],
    });
    expect(result.serialize().orderExpressions).toEqual([{ date: 'desc' }]);
  });

  it('applies limit', () => {
    const result = buildQuery({ table: 'transactions', limit: 10 });
    expect(result.serialize().limit).toBe(10);
  });

  it('applies offset', () => {
    const result = buildQuery({ table: 'transactions', offset: 5 });
    expect(result.serialize().offset).toBe(5);
  });

  it('applies calculate (scalar aggregate)', () => {
    const result = buildQuery({
      table: 'transactions',
      calculate: { $sum: '$amount' },
    });
    const state = result.serialize();
    expect(state.calculation).toBe(true);
    expect(state.selectExpressions).toEqual([{ result: { $sum: '$amount' } }]);
  });

  it('applies options.splits', () => {
    const result = buildQuery({
      table: 'transactions',
      options: { splits: 'grouped' },
    });
    expect(result.serialize().tableOptions).toEqual({ splits: 'grouped' });
  });

  it('applies withDead', () => {
    const result = buildQuery({ table: 'transactions', withDead: true });
    expect(result.serialize().withDead).toBe(true);
  });

  it('applies raw mode', () => {
    const result = buildQuery({ table: 'transactions', raw: true });
    expect(result.serialize().rawMode).toBe(true);
  });

  it('composes filter + select + orderBy + limit', () => {
    const result = buildQuery({
      table: 'transactions',
      filter: { date: { $gte: '2026-01-01' } },
      select: ['date', 'payee.name', 'amount'],
      orderBy: [{ date: 'desc' }],
      limit: 100,
    });
    const state = result.serialize();
    expect(state.table).toBe('transactions');
    expect(state.filterExpressions).toEqual([{ date: { $gte: '2026-01-01' } }]);
    expect(state.selectExpressions).toEqual(['date', 'payee.name', 'amount']);
    expect(state.orderExpressions).toEqual([{ date: 'desc' }]);
    expect(state.limit).toBe(100);
  });

  it('replicates the documented uncategorized-transactions spec', () => {
    // From prompts.ts ActualQL reference — this is the exact JSON shape
    // an LLM is instructed to construct for the run-query tool.
    const result = buildQuery({
      table: 'transactions',
      filter: {
        $and: [{ category: null }, { date: { $gte: '2026-02-26' } }],
      },
      select: ['date', 'account.name', 'payee.name', 'amount'],
      orderBy: [{ date: 'desc' }],
    });
    const state = result.serialize();
    expect(state.filterExpressions[0]).toEqual({
      $and: [{ category: null }, { date: { $gte: '2026-02-26' } }],
    });
    expect(state.selectExpressions).toHaveLength(4);
  });
});
