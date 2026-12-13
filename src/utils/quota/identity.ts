import type { AuthFileItem } from '@/types';
import { normalizeRecentRequestAuthIndex } from '@/utils/recentRequests';
import { isDevinFile, isPluginQuotaFile } from './validators';

const QUOTA_IDENTITY_SEPARATOR = '\0';

/**
 * Devin and backend quota providers can expose multiple credential identities
 * from one physical file, distinguished by auth_index.
 */
export function getQuotaCacheKey(file: AuthFileItem): string {
  if (!isDevinFile(file) && !isPluginQuotaFile(file)) return file.name;
  const authIndex = normalizeRecentRequestAuthIndex(file.authIndex);
  return `${file.name}${QUOTA_IDENTITY_SEPARATOR}${authIndex ?? ''}`;
}

/** Disambiguate same-name cards without ever falling back to account (a secret). */
export function getQuotaDisplayName(file: AuthFileItem): string {
  // A credential prefix is the name the owner gave the account.
  const name = (typeof file.prefix === 'string' && file.prefix.trim()) || file.name;
  if (!isDevinFile(file) && !isPluginQuotaFile(file)) return name;
  const identity = file.email?.trim() || normalizeRecentRequestAuthIndex(file.authIndex);
  return identity ? `${name} · ${identity}` : name;
}

/**
 * The account email shown under a prefixed card name, so a card named by its
 * prefix still says which account it is. Devin and plugin cards already carry
 * the email in their name.
 */
export function getQuotaAccountLabel(file: AuthFileItem): string | null {
  const prefix = typeof file.prefix === 'string' ? file.prefix.trim() : '';
  if (!prefix || isDevinFile(file) || isPluginQuotaFile(file)) return null;
  const email = typeof file.email === 'string' ? file.email.trim() : '';
  return email && email.toLowerCase() !== prefix.toLowerCase() ? email : null;
}

/** Resolve a cache identity back to the physical filename used by file mutations. */
export function getQuotaCacheFileName(key: string): string {
  const separatorIndex = key.indexOf(QUOTA_IDENTITY_SEPARATOR);
  return separatorIndex === -1 ? key : key.slice(0, separatorIndex);
}
