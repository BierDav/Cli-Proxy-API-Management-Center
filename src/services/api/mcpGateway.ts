/**
 * MCP gateway linking API (`/v8/management/mcp-gateway`).
 *
 * The backend links accounts for the gateway's built-in connectors (Google,
 * mailboxes, Matrix, Moodle) and reports each upstream's status. Responses
 * never carry secrets; `has_password` is the only hint about a stored
 * password. Everything is normalized here from `unknown`.
 */

import { isRecord } from '@/utils/helpers';
import { apiClient } from './client';

const BASE = '/mcp-gateway';

/** Calling a tool can start an upstream server first, so tests get more time. */
const TEST_TIMEOUT_MS = 120 * 1000;
/** Starting a link may ask the identity provider or Moodle site first. */
const LINK_TIMEOUT_MS = 60 * 1000;

export type McpConnectorKind = 'google' | 'mailbox' | 'matrix' | 'moodle' | 'hub';
/** Connectors that hold a linked account the page can unlink. */
export type McpLinkableKind = 'google' | 'matrix' | 'moodle';

export interface McpUpstreamStatus {
  state: string;
  transport: string;
  toolCount: number;
  lastError: string;
}

export interface McpUpstream {
  /** null: the gateway does not serve this upstream. */
  status: McpUpstreamStatus | null;
  tools: string[];
}

export interface McpGoogleConnector {
  name: string;
  disabled: boolean;
  clientReady: boolean;
  clientId: string;
  redirectUri: string;
  upstream: McpUpstream;
  account: { email: string; scopes: string[]; linkedAt: string } | null;
}

export type McpMailboxProvider = 'imap' | 'jmap';

export interface McpMailboxAccount {
  alias: string;
  provider: string;
  email: string;
  host: string;
  port?: number;
  smtpHost: string;
  smtpPort?: number;
  sessionUrl: string;
  username: string;
  hasPassword: boolean;
  readOnly: boolean;
  draftsOnly: boolean;
  allowedRecipients: string[];
  dailySendLimit?: number;
}

export interface McpMailboxConnector {
  name: string;
  disabled: boolean;
  accounts: McpMailboxAccount[];
  upstream: McpUpstream;
}

export interface McpMatrixConnector {
  name: string;
  disabled: boolean;
  url: string;
  homeserver: string;
  setupUrl: string;
  upstream: McpUpstream;
  account: { userId: string; deviceId: string; linkedAt: string } | null;
}

export interface McpMoodleConnector {
  name: string;
  disabled: boolean;
  upstream: McpUpstream;
  account: { url: string; fullName: string; linkedAt: string } | null;
}

export interface McpGatewayConnectors {
  enabled: boolean;
  publicUrl: string;
  google: McpGoogleConnector;
  mailbox: McpMailboxConnector;
  matrix: McpMatrixConnector;
  moodle: McpMoodleConnector;
  hub: { name: string; upstream: McpUpstream };
}

export interface McpConnectorPatch {
  enabled?: boolean;
  publicUrl?: string;
  disabled?: boolean;
  clientId?: string;
  /** An empty secret keeps the stored one. */
  clientSecret?: string;
  url?: string;
  homeserver?: string;
}

export interface McpTestResult {
  tool: string;
  isError: boolean;
  text: string;
  structured: unknown;
}

export type McpMoodleStart =
  | { mode: 'sso'; site: string; siteName: string; url: string; state: string }
  | { mode: 'password'; site: string; siteName: string };

export type McpMoodleTokenRequest =
  | { site: string; state: string; callbackUrl: string }
  | { site: string; token: string }
  | { site: string; username: string; password: string };

export interface McpMailboxInput {
  provider: McpMailboxProvider;
  email: string;
  host: string;
  port?: number;
  smtpHost: string;
  smtpPort?: number;
  sessionUrl: string;
  username: string;
  /** Empty keeps the stored password. */
  password: string;
  readOnly: boolean;
  draftsOnly: boolean;
  allowedRecipients: string[];
  dailySendLimit?: number;
}

const readString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const readBool = (value: unknown): boolean => value === true;
const readRecord = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});
const readOptionalInt = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined;
const readStringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(readString).filter(Boolean) : [];

export const normalizeMcpUpstream = (value: unknown): McpUpstream => {
  const raw = readRecord(value);
  const status = isRecord(raw.status) ? raw.status : null;
  return {
    status: status
      ? {
          state: readString(status.state) || 'unknown',
          transport: readString(status.transport),
          toolCount: readOptionalInt(status.tool_count) ?? 0,
          lastError: readString(status.last_error),
        }
      : null,
    tools: readStringList(raw.tools),
  };
};

const normalizeMailboxAccount = (value: unknown): McpMailboxAccount | null => {
  if (!isRecord(value)) return null;
  const alias = readString(value.alias);
  if (!alias) return null;
  return {
    alias,
    provider: readString(value.provider).toLowerCase(),
    email: readString(value.email),
    host: readString(value.host),
    port: readOptionalInt(value.port),
    smtpHost: readString(value.smtp_host),
    smtpPort: readOptionalInt(value.smtp_port),
    sessionUrl: readString(value.session_url),
    username: readString(value.username),
    hasPassword: readBool(value.has_password),
    readOnly: readBool(value.read_only),
    draftsOnly: readBool(value.drafts_only),
    allowedRecipients: readStringList(value.allowed_recipients),
    dailySendLimit: readOptionalInt(value.daily_send_limit),
  };
};

export const normalizeMcpGatewayConnectors = (payload: unknown): McpGatewayConnectors => {
  if (!isRecord(payload)) throw new TypeError('Invalid MCP gateway response');
  const google = readRecord(payload.google);
  const googleAccount = isRecord(google.account) ? google.account : null;
  const mailbox = readRecord(payload.mailbox);
  const matrix = readRecord(payload.matrix);
  const matrixAccount = isRecord(matrix.account) ? matrix.account : null;
  const moodle = readRecord(payload.moodle);
  const moodleAccount = isRecord(moodle.account) ? moodle.account : null;
  const hub = readRecord(payload.hub);

  return {
    enabled: readBool(payload.enabled),
    publicUrl: readString(payload.public_url),
    google: {
      name: readString(google.name),
      disabled: readBool(google.disabled),
      clientReady: readBool(google.client_ready),
      clientId: readString(google.client_id),
      redirectUri: readString(google.redirect_uri),
      upstream: normalizeMcpUpstream(google.upstream),
      account: googleAccount
        ? {
            email: readString(googleAccount.email),
            scopes: readStringList(googleAccount.scopes),
            linkedAt: readString(googleAccount.linked_at),
          }
        : null,
    },
    mailbox: {
      name: readString(mailbox.name),
      disabled: readBool(mailbox.disabled),
      accounts: Array.isArray(mailbox.accounts)
        ? mailbox.accounts
            .map(normalizeMailboxAccount)
            .filter((account): account is McpMailboxAccount => account !== null)
        : [],
      upstream: normalizeMcpUpstream(mailbox.upstream),
    },
    matrix: {
      name: readString(matrix.name),
      disabled: readBool(matrix.disabled),
      url: readString(matrix.url),
      homeserver: readString(matrix.homeserver),
      setupUrl: readString(matrix.setup_url),
      upstream: normalizeMcpUpstream(matrix.upstream),
      account: matrixAccount
        ? {
            userId: readString(matrixAccount.user_id),
            deviceId: readString(matrixAccount.device_id),
            linkedAt: readString(matrixAccount.linked_at),
          }
        : null,
    },
    moodle: {
      name: readString(moodle.name),
      disabled: readBool(moodle.disabled),
      upstream: normalizeMcpUpstream(moodle.upstream),
      account: moodleAccount
        ? {
            url: readString(moodleAccount.url),
            fullName: readString(moodleAccount.full_name),
            linkedAt: readString(moodleAccount.linked_at),
          }
        : null,
    },
    hub: { name: readString(hub.name), upstream: normalizeMcpUpstream(hub.upstream) },
  };
};

export const normalizeMcpTestResult = (payload: unknown): McpTestResult => {
  const raw = readRecord(payload);
  return {
    tool: readString(raw.tool),
    isError: readBool(raw.is_error),
    text: typeof raw.text === 'string' ? raw.text : '',
    structured: raw.structured ?? null,
  };
};

export const normalizeMcpMoodleStart = (payload: unknown): McpMoodleStart => {
  const raw = readRecord(payload);
  const site = readString(raw.site);
  const siteName = readString(raw.site_name);
  const url = readString(raw.url);
  const state = readString(raw.state);
  if (raw.mode === 'sso' && url && state) return { mode: 'sso', site, siteName, url, state };
  return { mode: 'password', site, siteName };
};

/** The URL a link start returns; the browser goes there to sign in. */
export const readMcpLinkUrl = (payload: unknown): string => {
  const url = readString(readRecord(payload).url);
  if (!/^https?:\/\//i.test(url)) throw new TypeError('The gateway returned no sign-in URL');
  return url;
};

export const serializeMcpConnectorPatch = (patch: McpConnectorPatch): Record<string, unknown> => {
  const body: Record<string, unknown> = {};
  if (patch.enabled !== undefined) body.enabled = patch.enabled;
  if (patch.publicUrl !== undefined) body.public_url = patch.publicUrl.trim();
  if (patch.disabled !== undefined) body.disabled = patch.disabled;
  if (patch.clientId !== undefined) body.client_id = patch.clientId.trim();
  if (patch.clientSecret !== undefined) body.client_secret = patch.clientSecret.trim();
  if (patch.url !== undefined) body.url = patch.url.trim();
  if (patch.homeserver !== undefined) body.homeserver = patch.homeserver.trim();
  return body;
};

export const serializeMcpMailboxInput = (input: McpMailboxInput): Record<string, unknown> => {
  const body: Record<string, unknown> = {
    provider: input.provider,
    email: input.email.trim(),
    host: input.host.trim(),
    username: input.username.trim(),
    password: input.password,
    read_only: input.readOnly,
    drafts_only: input.draftsOnly,
    allowed_recipients: input.allowedRecipients,
  };
  if (input.provider === 'imap') {
    if (input.port !== undefined) body.port = input.port;
    body.smtp_host = input.smtpHost.trim();
    if (input.smtpPort !== undefined) body.smtp_port = input.smtpPort;
  } else {
    body.session_url = input.sessionUrl.trim();
  }
  if (input.dailySendLimit !== undefined) body.daily_send_limit = input.dailySendLimit;
  return body;
};

export const serializeMcpMoodleToken = (
  request: McpMoodleTokenRequest
): Record<string, unknown> => {
  const site = request.site.trim();
  if ('callbackUrl' in request) {
    return { site, state: request.state, callback_url: request.callbackUrl.trim() };
  }
  if ('token' in request) return { site, token: request.token.trim() };
  return { site, username: request.username.trim(), password: request.password };
};

const connectorPath = (kind: McpConnectorKind) => `${BASE}/connectors/${kind}`;
const mailboxPath = (alias: string) =>
  `${BASE}/connectors/mailbox/accounts/${encodeURIComponent(alias)}`;

export const mcpGatewayApi = {
  async getConnectors(withTools = true): Promise<McpGatewayConnectors> {
    const data = await apiClient.get<unknown>(`${BASE}/connectors`, {
      params: withTools ? { tools: '1' } : undefined,
    });
    return normalizeMcpGatewayConnectors(data);
  },

  async patchConnector(kind: McpConnectorKind, patch: McpConnectorPatch): Promise<void> {
    await apiClient.patch(connectorPath(kind), serializeMcpConnectorPatch(patch));
  },

  async unlink(kind: McpLinkableKind): Promise<void> {
    await apiClient.delete(connectorPath(kind));
  },

  async test(kind: McpConnectorKind): Promise<McpTestResult> {
    const data = await apiClient.post<unknown>(`${connectorPath(kind)}/test`, undefined, {
      timeout: TEST_TIMEOUT_MS,
    });
    return normalizeMcpTestResult(data);
  },

  async startGoogleLink(): Promise<string> {
    const data = await apiClient.post<unknown>(`${connectorPath('google')}/link`, undefined, {
      timeout: LINK_TIMEOUT_MS,
    });
    return readMcpLinkUrl(data);
  },

  async startMatrixLink(): Promise<string> {
    const data = await apiClient.post<unknown>(`${connectorPath('matrix')}/link`, undefined, {
      timeout: LINK_TIMEOUT_MS,
    });
    return readMcpLinkUrl(data);
  },

  async startMoodleLink(site: string): Promise<McpMoodleStart> {
    const data = await apiClient.post<unknown>(
      `${connectorPath('moodle')}/link`,
      { site: site.trim() },
      { timeout: LINK_TIMEOUT_MS }
    );
    return normalizeMcpMoodleStart(data);
  },

  async saveMoodleToken(request: McpMoodleTokenRequest): Promise<{ fullName: string }> {
    const data = await apiClient.post<unknown>(
      `${connectorPath('moodle')}/token`,
      serializeMcpMoodleToken(request),
      { timeout: LINK_TIMEOUT_MS }
    );
    return { fullName: readString(readRecord(data).full_name) };
  },

  async putMailbox(alias: string, input: McpMailboxInput): Promise<void> {
    await apiClient.put(mailboxPath(alias), serializeMcpMailboxInput(input));
  },

  async deleteMailbox(alias: string): Promise<void> {
    await apiClient.delete(mailboxPath(alias));
  },
};
