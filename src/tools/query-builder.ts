import * as api from '@actual-app/api';

/**
 * High-level JSON form of an ActualQL query accepted by the `query` MCP tool.
 *
 * Mirrors the ActualQL reference embedded in `src/prompts.ts` — an LLM that
 * reads the reference is told to construct exactly this shape.
 */
export interface QuerySpec {
  table: string;
  filter?: Record<string, unknown>;
  select?: ReadonlyArray<string | Record<string, unknown>> | string | Record<string, unknown>;
  groupBy?: ReadonlyArray<string | Record<string, unknown>> | string | Record<string, unknown>;
  orderBy?: ReadonlyArray<string | Record<string, unknown>> | string | Record<string, unknown>;
  limit?: number;
  offset?: number;
  calculate?: string | Record<string, unknown>;
  options?: Record<string, unknown>;
  withDead?: boolean;
  raw?: boolean;
}

type Query = ReturnType<typeof api.q>;

function hasSerialize(value: unknown): value is Query {
  return (
    typeof value === 'object' &&
    value !== null &&
    'serialize' in value &&
    typeof (value as { serialize: unknown }).serialize === 'function'
  );
}

/**
 * Build a Query instance from the documented JSON spec.
 *
 * The `@actual-app/api` SDK exposes `aqlQuery(query)` which calls
 * `query.serialize()` on its argument, so the MCP cannot forward plain JSON
 * directly. This helper translates each documented field into the matching
 * Query method (`filter`, `select`, `groupBy`, ...). Inputs that are already
 * Query instances are passed through untouched.
 */
export function buildQuery(spec: unknown): Query {
  if (hasSerialize(spec)) return spec;

  // Some MCP clients send the query as a JSON string instead of an
  // object (e.g. when the parameter is typed `unknown`). Parse it so
  // both shapes work transparently.
  if (typeof spec === 'string') {
    try {
      spec = JSON.parse(spec) as unknown;
    } catch (e) {
      throw new Error(
        `query string is not valid JSON: ${e instanceof Error ? e.message : String(e)}`,
        { cause: e },
      );
    }
  }

  if (typeof spec !== 'object' || spec === null) {
    throw new Error('query must be an object with a "table" field');
  }

  const s = spec as Partial<QuerySpec>;
  if (typeof s.table !== 'string' || s.table.length === 0) {
    throw new Error('query is missing required "table" field');
  }

  let query: Query = api.q(s.table);

  if (s.filter !== undefined) {
    query = query.filter(s.filter);
  }

  if (s.select !== undefined) {
    query = query.select(s.select as unknown as Parameters<typeof query.select>[0]);
  }

  if (s.groupBy !== undefined) {
    query = query.groupBy(s.groupBy as unknown as Parameters<typeof query.groupBy>[0]);
  }

  if (s.orderBy !== undefined) {
    query = query.orderBy(s.orderBy as unknown as Parameters<typeof query.orderBy>[0]);
  }

  if (typeof s.limit === 'number') {
    query = query.limit(s.limit);
  }

  if (typeof s.offset === 'number') {
    query = query.offset(s.offset);
  }

  if (s.calculate !== undefined) {
    query = query.calculate(s.calculate);
  }

  if (s.options !== undefined) {
    query = query.options(s.options);
  }

  if (s.withDead === true) {
    query = query.withDead();
  }

  if (s.raw === true) {
    query = query.raw();
  }

  return query;
}
