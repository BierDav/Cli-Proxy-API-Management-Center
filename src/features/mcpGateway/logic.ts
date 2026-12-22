/**
 * Pure helpers for the MCP gateway page (React-free; see tests/mcpGateway.test.ts).
 */

import type { McpUpstreamStatus } from '@/services/api/mcpGateway';

export type UpstreamTone = 'muted' | 'success' | 'warning' | 'error';

export const KNOWN_UPSTREAM_STATES = [
  'idle',
  'connected',
  'disconnected',
  'error',
  'closed',
] as const;

/** Badge tone of an upstream state; idle (not used yet) is not a problem. */
export const upstreamTone = (state: string): UpstreamTone => {
  if (state === 'connected') return 'success';
  if (state === 'error') return 'error';
  if (state === 'idle') return 'muted';
  return 'warning';
};

/** Plugin servers first, then configured upstreams, each by name. */
export const sortUpstreams = (upstreams: McpUpstreamStatus[]): McpUpstreamStatus[] =>
  [...upstreams].sort((a, b) => {
    if (a.plugin !== b.plugin) return a.plugin ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

/** A backend without the status route answers 404; that is not a load failure. */
export const isStatusUnsupported = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'status' in error && error.status === 404;
