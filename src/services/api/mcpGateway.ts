/**
 * MCP gateway (`/mcp`) management.
 *
 * Settings are two fields of the `mcp-gateway` config section. They are read
 * one by one and written with one merging PATCH, so the legacy
 * `mcp-gateway.connectors` section (which may still hold old account
 * credentials) never reaches the browser and survives every save. The status is `GET /mcp-gateway/status`: every upstream the gateway
 * serves, including the MCP servers of plugins (transport `native`).
 * Accounts are no longer linked here; each integration's plugin links its own
 * accounts as host credentials. Everything is normalized here from `unknown`.
 */

import { isRecord } from '@/utils/helpers';
import { apiClient } from './client';
import { getConfigValue } from './configValue';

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
  lastError: string;
}

export interface McpGatewayStatus {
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
    lastError: readString(value.last_error),
  };
};

export const normalizeMcpGatewayStatus = (payload: unknown): McpGatewayStatus => {
  if (!isRecord(payload)) throw new TypeError('Invalid MCP gateway status response');
  return {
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

  /** Writes both fields at once; the backend keeps the section's other fields. */
  async saveSettings(settings: McpGatewaySettings): Promise<void> {
    await apiClient.patch(SECTION, {
      enabled: settings.enabled,
      'public-url': settings.publicUrl.trim(),
    });
  },

  async getStatus(): Promise<McpGatewayStatus> {
    return normalizeMcpGatewayStatus(await apiClient.get<unknown>(STATUS_PATH));
  },
};
