/**
 * MCP gateway (`/mcp`) management.
 *
 * Settings are the `mcp-gateway` config section, read and written field by
 * field through the v8 config API, so the legacy `mcp-gateway.connectors`
 * section (which may still hold old account credentials) never reaches the
 * browser. The status is `GET /mcp-gateway/status`: every upstream the gateway
 * serves, including the MCP servers of plugins (transport `native`).
 * Accounts are no longer linked here; each integration's plugin links its own
 * accounts as host credentials. Everything is normalized here from `unknown`.
 */

import { isRecord } from '@/utils/helpers';
import { apiClient } from './client';
import { getConfigValue, guardConfigConnection, isMissingConfigValue } from './configValue';

const SECTION = '/config/mcp-gateway';
const ENABLED_PATH = `${SECTION}/enabled`;
const PUBLIC_URL_PATH = `${SECTION}/public-url`;
const STATUS_PATH = '/mcp-gateway/status';

/** Transport the gateway reports for an MCP server a plugin serves in process. */
export const PLUGIN_SERVER_TRANSPORT = 'native';

export interface McpGatewaySettings {
  enabled: boolean;
  publicUrl: string;
}

export interface McpUpstreamStatus {
  /** Upstream name and tool prefix (`<name>__<tool>`). */
  name: string;
  /** `streamable-http`, `sse`, `stdio`, or `native` for a plugin server. */
  transport: string;
  /** True for an MCP server that a plugin serves. */
  plugin: boolean;
  /** `idle`, `connected`, `disconnected`, `error` or `closed`. */
  state: string;
  protocol: string;
  toolCount: number;
  toolsFetchedAt: string;
  lastConnectedAt: string;
  lastError: string;
  lastErrorAt: string;
}

export interface McpGatewayStatus {
  enabled: boolean;
  toolCacheTtl: string;
  upstreams: McpUpstreamStatus[];
}

const readString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const readCount = (value: unknown): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;

export const normalizeMcpUpstreamStatus = (value: unknown): McpUpstreamStatus | null => {
  if (!isRecord(value)) return null;
  const name = readString(value.name);
  if (!name) return null;
  const transport = readString(value.transport).toLowerCase();
  return {
    name,
    transport,
    plugin: transport === PLUGIN_SERVER_TRANSPORT,
    state: readString(value.state).toLowerCase() || 'unknown',
    protocol: readString(value.protocol),
    toolCount: readCount(value.tool_count),
    toolsFetchedAt: readString(value.tools_fetched_at),
    lastConnectedAt: readString(value.last_connected_at),
    lastError: readString(value.last_error),
    lastErrorAt: readString(value.last_error_at),
  };
};

export const normalizeMcpGatewayStatus = (payload: unknown): McpGatewayStatus => {
  if (!isRecord(payload)) throw new TypeError('Invalid MCP gateway status response');
  return {
    enabled: payload.enabled === true,
    toolCacheTtl: readString(payload.tool_cache_ttl),
    upstreams: Array.isArray(payload.upstreams)
      ? payload.upstreams
          .map(normalizeMcpUpstreamStatus)
          .filter((upstream): upstream is McpUpstreamStatus => upstream !== null)
      : [],
  };
};

export const mcpGatewayApi = {
  async getSettings(): Promise<McpGatewaySettings> {
    const [enabled, publicUrl] = await Promise.all([
      getConfigValue<unknown>(ENABLED_PATH, false),
      getConfigValue<unknown>(PUBLIC_URL_PATH, ''),
    ]);
    return { enabled: enabled === true, publicUrl: readString(publicUrl) };
  },

  /** Writes both fields; an empty public URL removes the field. Not atomic. */
  async saveSettings(settings: McpGatewaySettings): Promise<void> {
    const assertConnection = guardConfigConnection();
    await apiClient.put(ENABLED_PATH, settings.enabled);
    assertConnection();
    const publicUrl = settings.publicUrl.trim();
    if (publicUrl) {
      await apiClient.put(PUBLIC_URL_PATH, publicUrl);
      return;
    }
    try {
      await apiClient.delete(PUBLIC_URL_PATH);
    } catch (error) {
      if (!isMissingConfigValue(error)) throw error;
    }
  },

  async getStatus(): Promise<McpGatewayStatus> {
    return normalizeMcpGatewayStatus(await apiClient.get<unknown>(STATUS_PATH));
  },
};
