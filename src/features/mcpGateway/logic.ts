/**
 * Pure helpers for the MCP gateway page (React-free; see tests/mcpGateway.test.ts).
 */

import type {
  McpMailboxAccount,
  McpMailboxInput,
  McpMailboxProvider,
  McpUpstream,
} from '@/services/api/mcpGateway';

export type UpstreamTone = 'muted' | 'success' | 'warning' | 'error';

export interface UpstreamBadge {
  tone: UpstreamTone;
  /** i18n key under mcp_gateway.status. */
  labelKey: 'not_linked' | 'not_served' | 'state';
  /** Upstream state reported by the gateway (connected, error, …), for labelKey 'state'. */
  state: string;
  toolCount: number;
}

/** Mirrors the status pill of the former standalone gateway page. */
export const describeUpstream = (upstream: McpUpstream, linked: boolean): UpstreamBadge => {
  const status = upstream.status;
  if (!linked) return { tone: 'muted', labelKey: 'not_linked', state: '', toolCount: 0 };
  if (!status) return { tone: 'warning', labelKey: 'not_served', state: '', toolCount: 0 };
  const tone: UpstreamTone =
    status.state === 'error' ? 'error' : status.state === 'connected' ? 'success' : 'warning';
  return { tone, labelKey: 'state', state: status.state, toolCount: status.toolCount };
};

export type MailboxGuard =
  | { key: 'read_only' }
  | { key: 'drafts_only' }
  | { key: 'allowlist'; count: number }
  | { key: 'daily_limit'; limit: number };

export const describeMailboxGuards = (account: McpMailboxAccount): MailboxGuard[] => {
  const guards: MailboxGuard[] = [];
  if (account.readOnly) guards.push({ key: 'read_only' });
  if (account.draftsOnly) guards.push({ key: 'drafts_only' });
  if (account.allowedRecipients.length > 0) {
    guards.push({ key: 'allowlist', count: account.allowedRecipients.length });
  }
  if (account.dailySendLimit !== undefined) {
    guards.push({ key: 'daily_limit', limit: account.dailySendLimit });
  }
  return guards;
};

export interface MailboxForm {
  alias: string;
  provider: McpMailboxProvider;
  email: string;
  host: string;
  port: string;
  smtpHost: string;
  smtpPort: string;
  sessionUrl: string;
  username: string;
  password: string;
  readOnly: boolean;
  draftsOnly: boolean;
  allowedRecipients: string;
  dailySendLimit: string;
}

export const emptyMailboxForm = (): MailboxForm => ({
  alias: '',
  provider: 'jmap',
  email: '',
  host: '',
  port: '',
  smtpHost: '',
  smtpPort: '',
  sessionUrl: '',
  username: '',
  password: '',
  readOnly: false,
  draftsOnly: false,
  allowedRecipients: '',
  dailySendLimit: '',
});

/** Fills the form for editing. The password stays empty: an empty password keeps the stored one. */
export const mailboxFormFromAccount = (account: McpMailboxAccount): MailboxForm => ({
  alias: account.alias,
  provider: account.provider === 'imap' ? 'imap' : 'jmap',
  email: account.email,
  host: account.host,
  port: account.port === undefined ? '' : String(account.port),
  smtpHost: account.smtpHost,
  smtpPort: account.smtpPort === undefined ? '' : String(account.smtpPort),
  sessionUrl: account.sessionUrl,
  username: account.username,
  password: '',
  readOnly: account.readOnly,
  draftsOnly: account.draftsOnly,
  allowedRecipients: account.allowedRecipients.join(', '),
  dailySendLimit: account.dailySendLimit === undefined ? '' : String(account.dailySendLimit),
});

const MAILBOX_ALIAS_PATTERN = /^[A-Za-z0-9_-]+$/;
const NON_NEGATIVE_INTEGER = /^\d+$/;

export type MailboxFormError = 'alias_required' | 'alias_invalid' | 'number_invalid';

export type MailboxFormResult =
  { ok: true; alias: string; input: McpMailboxInput } | { ok: false; error: MailboxFormError };

const parseOptionalInteger = (value: string): number | undefined | null => {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!NON_NEGATIVE_INTEGER.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

export const splitRecipients = (value: string): string[] =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

export const buildMailboxInput = (form: MailboxForm): MailboxFormResult => {
  const alias = form.alias.trim();
  if (!alias) return { ok: false, error: 'alias_required' };
  if (!MAILBOX_ALIAS_PATTERN.test(alias)) return { ok: false, error: 'alias_invalid' };
  const imap = form.provider === 'imap';
  const port = imap ? parseOptionalInteger(form.port) : undefined;
  const smtpPort = imap ? parseOptionalInteger(form.smtpPort) : undefined;
  const dailySendLimit = parseOptionalInteger(form.dailySendLimit);
  if (port === null || smtpPort === null || dailySendLimit === null) {
    return { ok: false, error: 'number_invalid' };
  }
  return {
    ok: true,
    alias,
    input: {
      provider: form.provider,
      email: form.email.trim(),
      host: form.host.trim(),
      port,
      smtpHost: imap ? form.smtpHost.trim() : '',
      smtpPort,
      sessionUrl: imap ? '' : form.sessionUrl.trim(),
      username: form.username.trim(),
      password: form.password,
      readOnly: form.readOnly,
      draftsOnly: form.draftsOnly,
      allowedRecipients: splitRecipients(form.allowedRecipients),
      dailySendLimit,
    },
  };
};

export const LINKED_KINDS = ['google', 'matrix', 'moodle'] as const;
export type LinkedKind = (typeof LINKED_KINDS)[number];

/** Reads `?linked=<kind>` that the backend's OAuth/SSO callback appends after a sign-in. */
export const parseLinkedParam = (value: string | null): LinkedKind | null => {
  const normalized = (value ?? '').trim().toLowerCase();
  return (LINKED_KINDS as readonly string[]).includes(normalized)
    ? (normalized as LinkedKind)
    : null;
};

/** Pretty-prints an API result for the "last result" panel. */
export const formatResult = (value: unknown): string => {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2) ?? '';
  } catch {
    return String(value);
  }
};
