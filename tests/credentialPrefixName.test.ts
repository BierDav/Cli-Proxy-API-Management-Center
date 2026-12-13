import { describe, expect, test } from 'bun:test';
import { deriveAuthFileIdentity } from '../src/features/authFiles/identity';
import { matchesAuthFileSearch, sortAuthFiles } from '../src/features/authFiles/logic';
import { normalizeAuthFilesResponse } from '../src/services/api/authFiles';
import type { AuthFileItem, AuthFilesResponse } from '../src/types';
import { getQuotaAccountLabel, getQuotaDisplayName } from '../src/utils/quota/identity';

const authFile = (overrides: Partial<AuthFileItem> = {}): AuthFileItem => ({
  name: 'codex-abc12345-user@example.com-team.json',
  type: 'codex',
  ...overrides,
});

const responseWithRawFiles = (files: Array<Record<string, unknown>>): AuthFilesResponse =>
  ({ files }) as unknown as AuthFilesResponse;

describe('credential prefix as the account name', () => {
  test('leads with the prefix and moves the email to the secondary row', () => {
    expect(
      deriveAuthFileIdentity(authFile({ email: 'user@example.com', prefix: 'codex-david' }))
    ).toEqual({
      primary: 'codex-david',
      kind: 'prefix',
      secondary: 'user@example.com',
      fullName: 'codex-abc12345-user@example.com-team.json',
    });
  });

  test('shows the file name on the secondary row when there is no email', () => {
    const identity = deriveAuthFileIdentity(
      authFile({ name: 'kimi-1712345678901.json', type: 'kimi', prefix: ' kimi-main ' })
    );
    expect(identity.primary).toBe('kimi-main');
    expect(identity.kind).toBe('prefix');
    expect(identity.secondary).toBe('kimi-1712345678901');
  });

  test('drops a secondary row that only repeats the prefix', () => {
    const identity = deriveAuthFileIdentity(
      authFile({ name: 'codex-david.json', prefix: 'codex-david' })
    );
    expect(identity.secondary).toBeNull();
  });

  test('keeps the previous identity when the prefix is absent, blank or not a string', () => {
    for (const prefix of [undefined, '   ', 42 as unknown as string]) {
      const identity = deriveAuthFileIdentity(authFile({ email: 'user@example.com', prefix }));
      expect(identity.kind).toBe('email');
      expect(identity.primary).toBe('user@example.com');
      expect(identity.secondary).toBe('codex-abc12345-user@example.com-team');
    }
  });

  test('sorts A-Z by the prefix the card shows and finds credentials by prefix', () => {
    const zed = authFile({ name: 'a.json', email: 'a@example.com', prefix: 'zed' });
    const bob = authFile({ name: 'b.json', email: 'z@example.com', prefix: 'bob' });
    expect(sortAuthFiles([zed, bob], 'az').map((file) => file.name)).toEqual(['b.json', 'a.json']);
    expect(matchesAuthFileSearch(zed, 'ZE', null)).toBe(true);
    expect(matchesAuthFileSearch(bob, 'zed', null)).toBe(false);
  });

  test('normalizes the listed prefix to a trimmed string and drops anything else', () => {
    const result = normalizeAuthFilesResponse(
      responseWithRawFiles([
        { name: 'a.json', prefix: '  codex-david  ' },
        { name: 'b.json', prefix: '   ' },
        { name: 'c.json', prefix: { nested: true } },
        { name: 'd.json' },
      ])
    );
    expect(result.files.map((file) => file.prefix)).toEqual([
      'codex-david',
      undefined,
      undefined,
      undefined,
    ]);
  });

  test('uses the prefix as the quota card name', () => {
    expect(getQuotaDisplayName(authFile({ prefix: 'codex-david' }))).toBe('codex-david');
    expect(getQuotaDisplayName(authFile())).toBe('codex-abc12345-user@example.com-team.json');
    expect(
      getQuotaDisplayName({
        name: 'shared.json',
        provider: 'devin',
        authIndex: '42',
        email: 'demo@example.test',
        prefix: 'devin-team',
      })
    ).toBe('devin-team · demo@example.test');
  });

  test('shows the email under a prefixed quota card for every built-in provider', () => {
    for (const type of ['codex', 'claude', 'antigravity']) {
      expect(
        getQuotaAccountLabel(authFile({ type, email: ' user@example.com ', prefix: 'david' }))
      ).toBe('user@example.com');
    }
  });

  test('adds no email line without a prefix, without an email, or when the name has it', () => {
    expect(getQuotaAccountLabel(authFile({ email: 'user@example.com' }))).toBeNull();
    expect(getQuotaAccountLabel(authFile({ prefix: 'codex-david' }))).toBeNull();
    expect(
      getQuotaAccountLabel(authFile({ prefix: 'user@example.com', email: 'User@example.com' }))
    ).toBeNull();
    expect(
      getQuotaAccountLabel({
        name: 'shared.json',
        provider: 'devin',
        authIndex: '42',
        email: 'demo@example.test',
        prefix: 'devin-team',
      })
    ).toBeNull();
  });
});
