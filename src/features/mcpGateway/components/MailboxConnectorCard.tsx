import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Collapsible } from '@/components/ui/Collapsible';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import {
  mcpGatewayApi,
  type McpMailboxAccount,
  type McpMailboxConnector,
} from '@/services/api/mcpGateway';
import { useNotificationStore } from '@/stores';
import {
  buildMailboxInput,
  describeMailboxGuards,
  emptyMailboxForm,
  mailboxFormFromAccount,
  type MailboxForm,
  type MailboxGuard,
} from '../logic';
import type { RunAction } from '../useMcpGateway';
import { ConnectorControls, ConnectorSection } from './ConnectorSection';
import styles from '../McpGatewayPage.module.scss';

interface MailboxConnectorCardProps {
  mailbox: McpMailboxConnector;
  run: RunAction;
  busy: string | null;
}

const PROVIDER_OPTIONS = [
  { value: 'jmap', label: 'JMAP' },
  { value: 'imap', label: 'IMAP' },
];

export function MailboxConnectorCard({ mailbox, run, busy }: MailboxConnectorCardProps) {
  const { t } = useTranslation();
  const showNotification = useNotificationStore((state) => state.showNotification);
  const showConfirmation = useNotificationStore((state) => state.showConfirmation);
  const providerLabelId = useId();
  const [form, setForm] = useState<MailboxForm>(emptyMailboxForm);
  const [editing, setEditing] = useState<McpMailboxAccount | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const anyBusy = busy !== null;
  const imap = form.provider === 'imap';

  const update = <K extends keyof MailboxForm>(key: K, value: MailboxForm[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const guardLabel = (guard: MailboxGuard) => {
    switch (guard.key) {
      case 'allowlist':
        return t('mcp_gateway.mailbox.guard_allowlist', { recipients: guard.count });
      case 'daily_limit':
        return t('mcp_gateway.mailbox.guard_daily_limit', { limit: guard.limit });
      default:
        return t(`mcp_gateway.mailbox.guard_${guard.key}`);
    }
  };

  const edit = (account: McpMailboxAccount) => {
    setEditing(account);
    setForm(mailboxFormFromAccount(account));
    setFormOpen(true);
  };

  const reset = () => {
    setEditing(null);
    setForm(emptyMailboxForm());
  };

  const save = async () => {
    const built = buildMailboxInput(form);
    if (!built.ok) {
      showNotification(t(`mcp_gateway.mailbox.errors.${built.error}`), 'error');
      return;
    }
    const saved = await run(
      'mailbox:save',
      async () => {
        await mcpGatewayApi.putMailbox(built.alias, built.input);
        return true;
      },
      { success: t('mcp_gateway.saved') }
    );
    if (saved) reset();
  };

  const remove = (account: McpMailboxAccount) =>
    showConfirmation({
      title: t('mcp_gateway.mailbox.remove'),
      message: t('mcp_gateway.mailbox.remove_confirm', { alias: account.alias }),
      confirmText: t('mcp_gateway.mailbox.remove'),
      variant: 'danger',
      onConfirm: async () => {
        await run(
          `mailbox:remove:${account.alias}`,
          () => mcpGatewayApi.deleteMailbox(account.alias),
          {
            success: t('mcp_gateway.removed'),
          }
        );
        if (editing?.alias === account.alias) reset();
      },
    });

  const editingWithPassword =
    editing !== null && editing.alias === form.alias.trim() && editing.hasPassword;

  return (
    <ConnectorSection
      title={t('mcp_gateway.mailbox.title')}
      description={t('mcp_gateway.mailbox.description')}
      upstream={mailbox.upstream}
      linked={mailbox.accounts.length > 0}
    >
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t('mcp_gateway.mailbox.alias')}</th>
              <th>{t('mcp_gateway.mailbox.account')}</th>
              <th>{t('mcp_gateway.mailbox.guards')}</th>
              <th>
                <span className="visually-hidden">{t('mcp_gateway.mailbox.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {mailbox.accounts.length === 0 ? (
              <tr>
                <td colSpan={4} className={styles.muted}>
                  {t('mcp_gateway.mailbox.empty')}
                </td>
              </tr>
            ) : (
              mailbox.accounts.map((account) => {
                const guards = describeMailboxGuards(account).map(guardLabel);
                return (
                  <tr key={account.alias}>
                    <td>{account.alias}</td>
                    <td>
                      {[account.provider.toUpperCase(), account.email, account.host]
                        .filter(Boolean)
                        .join(' · ')}
                    </td>
                    <td>{guards.length ? guards.join(', ') : '–'}</td>
                    <td>
                      <div className={styles.rowActions}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => edit(account)}
                          disabled={anyBusy}
                          aria-label={t('mcp_gateway.mailbox.edit_named', { alias: account.alias })}
                        >
                          {t('mcp_gateway.mailbox.edit')}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => remove(account)}
                          loading={busy === `mailbox:remove:${account.alias}`}
                          disabled={anyBusy}
                          aria-label={t('mcp_gateway.mailbox.remove_named', {
                            alias: account.alias,
                          })}
                        >
                          {t('mcp_gateway.mailbox.remove')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Collapsible
        className={styles.upstreamDetails}
        label={
          editing
            ? t('mcp_gateway.mailbox.form_edit', { alias: editing.alias })
            : t('mcp_gateway.mailbox.form_add')
        }
        open={formOpen}
        onToggle={(event) => setFormOpen(event.currentTarget.open)}
      >
        <div className={styles.fieldGrid}>
          <Input
            label={t('mcp_gateway.mailbox.alias')}
            hint={t('mcp_gateway.mailbox.alias_hint')}
            placeholder="stalwart"
            value={form.alias}
            onChange={(event) => update('alias', event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <div className={styles.selectField}>
            <label id={providerLabelId}>{t('mcp_gateway.mailbox.provider')}</label>
            <Select
              value={form.provider}
              options={PROVIDER_OPTIONS}
              onChange={(value) => update('provider', value === 'imap' ? 'imap' : 'jmap')}
              ariaLabelledBy={providerLabelId}
            />
          </div>
          <Input
            label={t('mcp_gateway.mailbox.email')}
            type="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            autoComplete="off"
          />
        </div>
        <div className={styles.fieldGrid}>
          <Input
            label={t('mcp_gateway.mailbox.host')}
            placeholder="mail.example.com"
            value={form.host}
            onChange={(event) => update('host', event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          {imap ? (
            <>
              <Input
                label={t('mcp_gateway.mailbox.imap_port')}
                inputMode="numeric"
                placeholder="993"
                value={form.port}
                onChange={(event) => update('port', event.target.value)}
              />
              <Input
                label={t('mcp_gateway.mailbox.smtp_host')}
                value={form.smtpHost}
                onChange={(event) => update('smtpHost', event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              <Input
                label={t('mcp_gateway.mailbox.smtp_port')}
                inputMode="numeric"
                placeholder="587"
                value={form.smtpPort}
                onChange={(event) => update('smtpPort', event.target.value)}
              />
            </>
          ) : (
            <Input
              label={t('mcp_gateway.mailbox.session_url')}
              placeholder="https://host/.well-known/jmap"
              value={form.sessionUrl}
              onChange={(event) => update('sessionUrl', event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </div>
        <div className={styles.fieldGrid}>
          <Input
            label={t('mcp_gateway.mailbox.username')}
            value={form.username}
            onChange={(event) => update('username', event.target.value)}
            autoComplete="off"
          />
          <Input
            label={t('mcp_gateway.mailbox.password')}
            type="password"
            placeholder={editingWithPassword ? t('mcp_gateway.unchanged') : ''}
            hint={t('mcp_gateway.mailbox.password_hint')}
            value={form.password}
            onChange={(event) => update('password', event.target.value)}
            autoComplete="new-password"
          />
        </div>
        <div className={styles.checks}>
          <ToggleSwitch
            checked={form.readOnly}
            onChange={(value) => update('readOnly', value)}
            label={t('mcp_gateway.mailbox.read_only')}
          />
          <ToggleSwitch
            checked={form.draftsOnly}
            onChange={(value) => update('draftsOnly', value)}
            label={t('mcp_gateway.mailbox.drafts_only')}
          />
        </div>
        <div className={styles.fieldGrid}>
          <Input
            label={t('mcp_gateway.mailbox.allowed_recipients')}
            placeholder="@example.com, friend@example.org"
            value={form.allowedRecipients}
            onChange={(event) => update('allowedRecipients', event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <Input
            label={t('mcp_gateway.mailbox.daily_send_limit')}
            inputMode="numeric"
            placeholder="100"
            value={form.dailySendLimit}
            onChange={(event) => update('dailySendLimit', event.target.value)}
          />
        </div>
        <div className={styles.actions}>
          <Button
            size="sm"
            onClick={() => void save()}
            loading={busy === 'mailbox:save'}
            disabled={anyBusy}
          >
            {t('mcp_gateway.mailbox.save')}
          </Button>
          {(editing || form.alias) && (
            <Button variant="ghost" size="sm" onClick={reset} disabled={anyBusy}>
              {t('mcp_gateway.mailbox.clear')}
            </Button>
          )}
        </div>
      </Collapsible>

      <ConnectorControls kind="mailbox" run={run} busy={busy} disabled={mailbox.disabled} />
    </ConnectorSection>
  );
}
