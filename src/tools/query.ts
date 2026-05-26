import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpServerDeps } from '../server.js';
import { ok, err, readTool, adaptRead } from './shared.js';
import { buildQuery } from './query-builder.js';

export function registerQueryTool(server: McpServer, deps: McpServerDeps): void {
  const { client, coalescer } = deps;

  server.registerTool(
    'query',
    {
      description: 'Run a free-form ActualQL query against the budget. Read-only.',
      inputSchema: { query: z.unknown() },
    },
    adaptRead(
      readTool(coalescer, async ({ query }) => {
        let built;
        try {
          built = buildQuery(query);
        } catch (e) {
          return err(`invalid query: ${e instanceof Error ? e.message : String(e)}`);
        }
        const result = await client.runQuery(built);
        return ok(JSON.stringify(result, null, 2));
      }),
    ),
  );
}
