import { describe, expect, spyOn, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import i18n from '@/i18n';
import { apiClient } from '@/services/api/client';
import { mcpGatewayApi, normalizeMcpGatewayStatus } from '@/services/api/mcpGateway';
import { isStatusUnsupported, sortUpstreams, upstreamTone } from '@/features/mcpGateway/logic';
import { GatewaySettingsCard } from '@/features/mcpGateway/components/GatewaySettingsCard';
import { PluginAccountsCard } from '@/features/mcpGateway/components/PluginAccountsCard';
import { UpstreamsCard } from '@/features/mcpGateway/components/UpstreamsCard';
import { McpGatewayPage } from '@/features/mcpGateway/McpGatewayPage';

// Shape of GET /mcp-gateway/status (internal/mcpgateway Gateway.Status).
const statusPayload = {
  enabled: true,
  tool_cache_ttl: '5m0s',
  upstreams: [
    {
      name: 'docs',
      transport: 'streamable-http',
      state: 'error',
      tool_count: 0,
      last_error: 'connect: refused',
      last_error_at: '2026-12-06T10:00:00Z',
    },
    {
      name: 'mail',
      transport: 'native',
      state: 'connected',
      protocol: '2026-07-28',
      tool_count: 12,
      tools_fetched_at: '2026-12-06T10:00:00Z',
    },
    { name: 'google', transport: 'native', state: 'idle', tool_count: 'many' },
    { name: '', transport: 'stdio' },
    'garbage',
  ],
};

const notFound = (apiCode?: string) =>
  Object.assign(new Error('not found'), { status: 404, ...(apiCode ? { apiCode } : {}) });

describe('MCP gateway API', () => {
  test('normalizes the status and marks plugin servers', () => {
    const status = normalizeMcpGatewayStatus(statusPayload);
    expect(status.enabled).toBe(true);
    expect(status.toolCacheTtl).toBe('5m0s');
    expect(status.upstreams.map((upstream) => upstream.name)).toEqual(['docs', 'mail', 'google']);
    expect(status.upstreams[0]).toMatchObject({
      transport: 'streamable-http',
      plugin: false,
      state: 'error',
      lastError: 'connect: refused',
    });
    expect(status.upstreams[1]).toMatchObject({
      plugin: true,
      protocol: '2026-07-28',
      toolCount: 12,
    });
    expect(status.upstreams[2]?.toolCount).toBe(0);
  });

  test('rejects a status response that is not an object', () => {
    for (const invalid of [null, '<html></html>', []]) {
      expect(() => normalizeMcpGatewayStatus(invalid)).toThrow(TypeError);
    }
    expect(normalizeMcpGatewayStatus({}).upstreams).toEqual([]);
  });

  test('reads and writes only the settings fields, never the connectors section', async () => {
    const get = spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/config/mcp-gateway/enabled') return true;
      throw notFound('not_found');
    });
    const put = spyOn(apiClient, 'put').mockResolvedValue({ status: 'ok' });
    const del = spyOn(apiClient, 'delete').mockRejectedValue(notFound('not_found'));
    try {
      expect(await mcpGatewayApi.getSettings()).toEqual({ enabled: true, publicUrl: '' });
      expect(get.mock.calls.map((call) => call[0]).sort()).toEqual([
        '/config/mcp-gateway/enabled',
        '/config/mcp-gateway/public-url',
      ]);

      await mcpGatewayApi.saveSettings({ enabled: false, publicUrl: ' https://p.example ' });
      expect(put.mock.calls).toEqual([
        ['/config/mcp-gateway/enabled', false],
        ['/config/mcp-gateway/public-url', 'https://p.example'],
      ]);

      // Clearing the URL removes the field; an already absent field is fine.
      await mcpGatewayApi.saveSettings({ enabled: true, publicUrl: '  ' });
      expect(del.mock.calls.map((call) => call[0])).toEqual(['/config/mcp-gateway/public-url']);
    } finally {
      get.mockRestore();
      put.mockRestore();
      del.mockRestore();
    }
  });

  test('loads the status from the v8 status route', async () => {
    const get = spyOn(apiClient, 'get').mockResolvedValue(statusPayload);
    try {
      const status = await mcpGatewayApi.getStatus();
      expect(get).toHaveBeenCalledWith('/mcp-gateway/status');
      expect(status.upstreams).toHaveLength(3);
    } finally {
      get.mockRestore();
    }
  });
});

describe('MCP gateway page logic', () => {
  test('lists plugin servers first, each group by name', () => {
    const { upstreams } = normalizeMcpGatewayStatus(statusPayload);
    expect(sortUpstreams(upstreams).map((upstream) => upstream.name)).toEqual([
      'google',
      'mail',
      'docs',
    ]);
  });

  test('maps states to badge tones', () => {
    expect(upstreamTone('connected')).toBe('success');
    expect(upstreamTone('error')).toBe('error');
    expect(upstreamTone('idle')).toBe('muted');
    expect(upstreamTone('disconnected')).toBe('warning');
  });

  test('treats only a 404 as a backend without the status route', () => {
    expect(isStatusUnsupported(notFound())).toBe(true);
    expect(isStatusUnsupported(Object.assign(new Error('x'), { status: 500 }))).toBe(false);
    expect(isStatusUnsupported(null)).toBe(false);
  });
});

describe('MCP gateway page rendering', () => {
  const translations = i18n.cloneInstance({ lng: 'en' });
  const render = (element: ReturnType<typeof createElement>) =>
    renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n: translations },
        createElement(MemoryRouter, { initialEntries: ['/mcp-gateway'] }, element)
      )
    );

  test('renders the page shell and where accounts are linked now', () => {
    const markup = render(createElement(McpGatewayPage));
    expect(markup).toContain('MCP Gateway');
    expect(markup).toContain('<code>/mcp</code>');
    expect(markup).toContain('no longer linked here');
  });

  test('links accounts to the plugins, OAuth login and credentials pages', () => {
    const markup = render(createElement(PluginAccountsCard, { supportsPlugin: true }));
    expect(markup).toContain('href="/plugins"');
    expect(markup).toContain('href="/oauth"');
    expect(markup).toContain('href="/auth-files"');
    const without = render(createElement(PluginAccountsCard, { supportsPlugin: false }));
    expect(without).not.toContain('href="/plugins"');
    expect(without).toContain('does not support plugins');
  });

  test('renders plugin servers and configured upstreams with their status', () => {
    const status = normalizeMcpGatewayStatus(statusPayload);
    const markup = render(
      createElement(UpstreamsCard, { state: { kind: 'ready', status }, onRetry: () => {} })
    );
    expect(markup).toContain('<code>mail__*</code>');
    expect(markup).toContain('Plugin');
    expect(markup).toContain('Configured (streamable-http)');
    expect(markup).toContain('connected · 12 tools');
    expect(markup).toContain('title="connect: refused"');
    expect(markup).toContain('2026-07-28');
  });

  test('explains a backend without the status route and an empty gateway', () => {
    const unsupported = render(
      createElement(UpstreamsCard, { state: { kind: 'unsupported' }, onRetry: () => {} })
    );
    expect(unsupported).toContain('does not report the gateway status');
    const empty = render(
      createElement(UpstreamsCard, {
        state: { kind: 'ready', status: normalizeMcpGatewayStatus({ upstreams: [] }) },
        onRetry: () => {},
      })
    );
    expect(empty).toContain('No upstreams yet');
  });

  test('renders the saved settings', () => {
    const markup = render(
      createElement(GatewaySettingsCard, {
        settings: { enabled: true, publicUrl: 'https://p.example' },
        saving: false,
        onSave: () => {},
      })
    );
    expect(markup).toContain('Serving /mcp');
    expect(markup).toContain('value="https://p.example"');
  });
});
