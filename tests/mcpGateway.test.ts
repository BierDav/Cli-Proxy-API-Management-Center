import { describe, expect, spyOn, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import i18n from '@/i18n';
import { apiClient } from '@/services/api/client';
import {
  mcpGatewayApi,
  normalizeMcpGatewayConnectors,
  normalizeMcpMoodleStart,
  normalizeMcpTestResult,
  readMcpLinkUrl,
  serializeMcpConnectorPatch,
  serializeMcpMailboxInput,
  serializeMcpMoodleToken,
} from '@/services/api/mcpGateway';
import {
  buildMailboxInput,
  describeMailboxGuards,
  describeUpstream,
  emptyMailboxForm,
  mailboxFormFromAccount,
  parseLinkedParam,
} from '@/features/mcpGateway/logic';
import { UpstreamBadge } from '@/features/mcpGateway/components/ConnectorSection';
import { GatewaySettingsCard } from '@/features/mcpGateway/components/GatewaySettingsCard';
import { GoogleConnectorCard } from '@/features/mcpGateway/components/GoogleConnectorCard';
import { MailboxConnectorCard } from '@/features/mcpGateway/components/MailboxConnectorCard';
import { MatrixConnectorCard } from '@/features/mcpGateway/components/MatrixConnectorCard';
import { MoodleConnectorCard } from '@/features/mcpGateway/components/MoodleConnectorCard';
import { McpGatewayPage } from '@/features/mcpGateway/McpGatewayPage';

// Shape of GET /v8/management/mcp-gateway/connectors?tools=1 (internal/mcpgateway/linking.go).
const connectorsPayload = {
  enabled: true,
  public_url: 'https://admin.example.com',
  google: {
    name: 'google',
    disabled: false,
    client_ready: true,
    client_id: 'client.apps.googleusercontent.com',
    redirect_uri: 'https://admin.example.com/mcp-gateway/callback',
    upstream: {
      status: { name: 'google', transport: 'stdio', state: 'connected', tool_count: 3 },
      tools: ['google__list_calendars', 7, ''],
    },
    account: {
      email: 'owner@example.com',
      scopes: ['openid'],
      linked_at: '2026-12-01T10:00:00Z',
      refresh_token: 'must-not-surface',
    },
  },
  mailbox: {
    name: 'mail',
    disabled: true,
    accounts: [
      {
        alias: 'work',
        provider: 'IMAP',
        email: 'me@example.com',
        host: 'imap.example.com',
        port: 993,
        smtp_host: 'smtp.example.com',
        smtp_port: 587,
        has_password: true,
        read_only: true,
        drafts_only: false,
        allowed_recipients: ['@example.com'],
        daily_send_limit: 0,
        password: 'must-not-surface',
      },
      { alias: '', provider: 'jmap' },
      'garbage',
    ],
    upstream: {},
  },
  matrix: {
    name: 'matrix',
    disabled: false,
    url: 'https://matrix-mcp.example.com/mcp',
    homeserver: 'https://matrix.example.com',
    setup_url: 'https://matrix-mcp.example.com/setup',
    upstream: { status: { state: 'error', tool_count: 0, last_error: 'boom' } },
    account: null,
  },
  moodle: {
    name: 'moodle',
    disabled: false,
    upstream: {},
    account: { url: 'https://moodle.example.edu', full_name: 'Ada', linked_at: 'x' },
  },
  hub: { name: 'hub', upstream: { status: { state: 'idle', tool_count: 'many' } } },
};

describe('MCP gateway API normalization', () => {
  test('normalizes the connector list and drops what it cannot trust', () => {
    const data = normalizeMcpGatewayConnectors(connectorsPayload);
    expect(data.enabled).toBe(true);
    expect(data.publicUrl).toBe('https://admin.example.com');
    expect(data.google).toEqual({
      name: 'google',
      disabled: false,
      clientReady: true,
      clientId: 'client.apps.googleusercontent.com',
      redirectUri: 'https://admin.example.com/mcp-gateway/callback',
      upstream: {
        status: { state: 'connected', transport: 'stdio', toolCount: 3, lastError: '' },
        tools: ['google__list_calendars'],
      },
      account: { email: 'owner@example.com', scopes: ['openid'], linkedAt: '2026-12-01T10:00:00Z' },
    });
    expect(data.mailbox.disabled).toBe(true);
    expect(data.mailbox.accounts).toEqual([
      {
        alias: 'work',
        provider: 'imap',
        email: 'me@example.com',
        host: 'imap.example.com',
        port: 993,
        smtpHost: 'smtp.example.com',
        smtpPort: 587,
        sessionUrl: '',
        username: '',
        hasPassword: true,
        readOnly: true,
        draftsOnly: false,
        allowedRecipients: ['@example.com'],
        dailySendLimit: 0,
      },
    ]);
    expect(data.mailbox.upstream).toEqual({ status: null, tools: [] });
    expect(data.matrix.account).toBeNull();
    expect(data.matrix.upstream.status?.lastError).toBe('boom');
    expect(data.moodle.account).toEqual({
      url: 'https://moodle.example.edu',
      fullName: 'Ada',
      linkedAt: 'x',
    });
    expect(data.hub.upstream.status?.toolCount).toBe(0);
    expect(JSON.stringify(data)).not.toContain('must-not-surface');
  });

  test('rejects a response that is not an object', () => {
    for (const invalid of [null, '<html></html>', []]) {
      expect(() => normalizeMcpGatewayConnectors(invalid)).toThrow(TypeError);
    }
  });

  test('tolerates missing connector sections', () => {
    const data = normalizeMcpGatewayConnectors({});
    expect(data.enabled).toBe(false);
    expect(data.google.account).toBeNull();
    expect(data.mailbox.accounts).toEqual([]);
    expect(data.hub.upstream).toEqual({ status: null, tools: [] });
  });

  test('normalizes test results, Moodle starts and link URLs', () => {
    expect(
      normalizeMcpTestResult({ tool: 'mail__list_accounts', is_error: true, text: 'no' })
    ).toEqual({ tool: 'mail__list_accounts', isError: true, text: 'no', structured: null });
    expect(
      normalizeMcpMoodleStart({
        mode: 'sso',
        site: 'https://m.edu',
        url: 'https://m.edu/l',
        state: 's',
      })
    ).toEqual({
      mode: 'sso',
      site: 'https://m.edu',
      siteName: '',
      url: 'https://m.edu/l',
      state: 's',
    });
    // An SSO answer without its launch URL cannot be finished; fall back to the password form.
    expect(normalizeMcpMoodleStart({ mode: 'sso', site: 'https://m.edu' }).mode).toBe('password');
    expect(readMcpLinkUrl({ url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' })).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth?x=1'
    );
    expect(() => readMcpLinkUrl({ url: 'javascript:alert(1)' })).toThrow(TypeError);
    expect(() => readMcpLinkUrl({})).toThrow(TypeError);
  });

  test('serializes patches, mailboxes and Moodle tokens in the backend field names', () => {
    expect(
      serializeMcpConnectorPatch({ enabled: false, publicUrl: ' https://a.example ' })
    ).toEqual({
      enabled: false,
      public_url: 'https://a.example',
    });
    expect(serializeMcpConnectorPatch({ clientId: ' id ', clientSecret: '' })).toEqual({
      client_id: 'id',
      client_secret: '',
    });
    expect(
      serializeMcpMoodleToken({
        site: 'https://m.edu',
        state: 's',
        callbackUrl: ' moodlemobile://token=abc ',
      })
    ).toEqual({ site: 'https://m.edu', state: 's', callback_url: 'moodlemobile://token=abc' });
    expect(serializeMcpMoodleToken({ site: 'https://m.edu', token: ' t ' })).toEqual({
      site: 'https://m.edu',
      token: 't',
    });
    expect(
      serializeMcpMoodleToken({ site: 'https://m.edu', username: ' ada ', password: ' pw ' })
    ).toEqual({ site: 'https://m.edu', username: 'ada', password: ' pw ' });
  });

  test('calls the linking routes through the shared client', async () => {
    const get = spyOn(apiClient, 'get').mockResolvedValue(connectorsPayload);
    const put = spyOn(apiClient, 'put').mockResolvedValue({ status: 'ok' });
    const del = spyOn(apiClient, 'delete').mockResolvedValue({ status: 'ok' });
    const post = spyOn(apiClient, 'post').mockResolvedValue({ url: 'https://idp.example/x' });
    try {
      await mcpGatewayApi.getConnectors();
      expect(get).toHaveBeenCalledWith('/mcp-gateway/connectors', { params: { tools: '1' } });

      const built = buildMailboxInput({
        ...emptyMailboxForm(),
        alias: 'work_1',
        email: 'x@y',
        host: 'h',
      });
      if (!built.ok) throw new Error('expected a valid form');
      await mcpGatewayApi.putMailbox('work/1', built.input);
      expect(put.mock.calls[0]?.[0]).toBe('/mcp-gateway/connectors/mailbox/accounts/work%2F1');

      await mcpGatewayApi.deleteMailbox('work');
      await mcpGatewayApi.unlink('matrix');
      expect(del.mock.calls.map((call) => call[0])).toEqual([
        '/mcp-gateway/connectors/mailbox/accounts/work',
        '/mcp-gateway/connectors/matrix',
      ]);

      expect(await mcpGatewayApi.startGoogleLink()).toBe('https://idp.example/x');
      expect(post.mock.calls[0]?.[0]).toBe('/mcp-gateway/connectors/google/link');
    } finally {
      get.mockRestore();
      put.mockRestore();
      del.mockRestore();
      post.mockRestore();
    }
  });
});

describe('MCP gateway page logic', () => {
  test('describes the upstream like the status pill of the old page', () => {
    const connected = {
      status: { state: 'connected', transport: '', toolCount: 4, lastError: '' },
      tools: [],
    };
    expect(describeUpstream(connected, false).labelKey).toBe('not_linked');
    expect(describeUpstream({ status: null, tools: [] }, true)).toMatchObject({
      tone: 'warning',
      labelKey: 'not_served',
    });
    expect(describeUpstream(connected, true)).toMatchObject({ tone: 'success', toolCount: 4 });
    expect(
      describeUpstream({ status: { ...connected.status, state: 'error' }, tools: [] }, true).tone
    ).toBe('error');
    expect(
      describeUpstream({ status: { ...connected.status, state: 'idle' }, tools: [] }, true).tone
    ).toBe('warning');
  });

  test('round-trips a mailbox account through the form without its password', () => {
    const data = normalizeMcpGatewayConnectors(connectorsPayload);
    const account = data.mailbox.accounts[0]!;
    const form = mailboxFormFromAccount(account);
    expect(form.password).toBe('');
    expect(form.allowedRecipients).toBe('@example.com');
    expect(form.dailySendLimit).toBe('0');
    const built = buildMailboxInput(form);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.alias).toBe('work');
    expect(serializeMcpMailboxInput(built.input)).toEqual({
      provider: 'imap',
      email: 'me@example.com',
      host: 'imap.example.com',
      port: 993,
      smtp_host: 'smtp.example.com',
      smtp_port: 587,
      username: '',
      password: '',
      read_only: true,
      drafts_only: false,
      allowed_recipients: ['@example.com'],
      daily_send_limit: 0,
    });
    expect(describeMailboxGuards(account)).toEqual([
      { key: 'read_only' },
      { key: 'allowlist', count: 1 },
      { key: 'daily_limit', limit: 0 },
    ]);
  });

  test('sends only the fields of the chosen mailbox protocol', () => {
    const built = buildMailboxInput({
      ...emptyMailboxForm(),
      alias: 'jm',
      provider: 'jmap',
      port: '993',
      smtpHost: 'smtp.example.com',
      sessionUrl: ' https://h/.well-known/jmap ',
      allowedRecipients: ' a@x, , @y ',
    });
    if (!built.ok) throw new Error('expected a valid form');
    const body = serializeMcpMailboxInput(built.input);
    expect(body).not.toHaveProperty('port');
    expect(body).not.toHaveProperty('smtp_host');
    expect(body.session_url).toBe('https://h/.well-known/jmap');
    expect(body.allowed_recipients).toEqual(['a@x', '@y']);
    expect(body).not.toHaveProperty('daily_send_limit');
  });

  test('validates the alias and numbers before saving a mailbox', () => {
    expect(buildMailboxInput(emptyMailboxForm())).toEqual({ ok: false, error: 'alias_required' });
    expect(buildMailboxInput({ ...emptyMailboxForm(), alias: 'a b' })).toEqual({
      ok: false,
      error: 'alias_invalid',
    });
    expect(
      buildMailboxInput({ ...emptyMailboxForm(), alias: 'a', provider: 'imap', port: '99.5' })
    ).toEqual({ ok: false, error: 'number_invalid' });
    expect(buildMailboxInput({ ...emptyMailboxForm(), alias: 'a', dailySendLimit: '-1' })).toEqual({
      ok: false,
      error: 'number_invalid',
    });
  });

  test('reads only known kinds from the linked parameter', () => {
    expect(parseLinkedParam('google')).toBe('google');
    expect(parseLinkedParam(' Matrix ')).toBe('matrix');
    expect(parseLinkedParam('<script>')).toBeNull();
    expect(parseLinkedParam(null)).toBeNull();
  });

  test('renders the status badge with the last error as its title', () => {
    const markup = renderToStaticMarkup(
      createElement(UpstreamBadge, {
        upstream: {
          status: { state: 'error', transport: '', toolCount: 0, lastError: 'boom' },
          tools: [],
        },
        linked: true,
      })
    );
    expect(markup).toContain('title="boom"');
  });
});

describe('MCP gateway page rendering', () => {
  const translations = i18n.cloneInstance({ lng: 'en' });
  const render = (element: ReturnType<typeof createElement>) =>
    renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n: translations },
        createElement(MemoryRouter, { initialEntries: ['/mcp-gateway?linked=google'] }, element)
      )
    );
  const data = normalizeMcpGatewayConnectors(connectorsPayload);
  const run = async () => undefined;

  test('renders the page shell before the connectors load', () => {
    const markup = render(createElement(McpGatewayPage));
    expect(markup).toContain('MCP Gateway');
    expect(markup).toContain('<code>/mcp</code>');
  });

  test('renders every connector card with its account and never a secret', () => {
    const markup = [
      render(createElement(GatewaySettingsCard, { data, run, busy: null })),
      render(createElement(GoogleConnectorCard, { google: data.google, run, busy: null })),
      render(createElement(MailboxConnectorCard, { mailbox: data.mailbox, run, busy: null })),
      render(createElement(MatrixConnectorCard, { matrix: data.matrix, run, busy: null })),
      render(createElement(MoodleConnectorCard, { moodle: data.moodle, run, busy: null })),
    ].join('\n');
    expect(markup).toContain('https://admin.example.com/mcp-gateway/callback');
    expect(markup).toContain('Linked: owner@example.com');
    expect(markup).toContain('IMAP · me@example.com · imap.example.com');
    expect(markup).toContain('read only, allowlist (1), ≤0/day');
    expect(markup).toContain('href="https://matrix-mcp.example.com/setup"');
    expect(markup).toContain('Linked: Ada at https://moodle.example.edu');
    expect(markup).toContain('connected · 3 tools');
    expect(markup).not.toContain('must-not-surface');
  });
});
