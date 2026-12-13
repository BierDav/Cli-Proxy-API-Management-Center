import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { mcpGatewayApi, type McpGoogleConnector } from '@/services/api/mcpGateway';
import type { RunAction } from '../useMcpGateway';
import { ConnectorControls, ConnectorSection } from './ConnectorSection';
import styles from '../McpGatewayPage.module.scss';

interface GoogleConnectorCardProps {
  google: McpGoogleConnector;
  run: RunAction;
  busy: string | null;
}

export function GoogleConnectorCard({ google, run, busy }: GoogleConnectorCardProps) {
  const { t } = useTranslation();
  const [clientId, setClientId] = useState(google.clientId);
  // The secret is never returned; an empty field keeps the stored one.
  const [clientSecret, setClientSecret] = useState('');
  const anyBusy = busy !== null;

  const saveClient = async () => {
    const saved = await run(
      'google:save',
      async () => {
        await mcpGatewayApi.patchConnector('google', { clientId, clientSecret });
        return true;
      },
      { success: t('mcp_gateway.saved') }
    );
    if (saved) setClientSecret('');
  };

  const link = () =>
    void run(
      'google:link',
      async () => {
        const url = await mcpGatewayApi.startGoogleLink();
        window.location.assign(url);
      },
      { reload: false }
    );

  const account = google.account;
  return (
    <ConnectorSection
      title={t('mcp_gateway.google.title')}
      description={
        <Trans
          i18nKey="mcp_gateway.google.description"
          values={{ redirect: google.redirectUri || '–' }}
          components={{ code: <code /> }}
        />
      }
      upstream={google.upstream}
      linked={account !== null}
    >
      <div className={styles.fieldGrid}>
        <Input
          label={t('mcp_gateway.google.client_id')}
          value={clientId}
          onChange={(event) => setClientId(event.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        <Input
          label={t('mcp_gateway.google.client_secret')}
          type="password"
          placeholder={t('mcp_gateway.unchanged')}
          value={clientSecret}
          onChange={(event) => setClientSecret(event.target.value)}
          autoComplete="new-password"
        />
      </div>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void saveClient()}
          loading={busy === 'google:save'}
          disabled={anyBusy}
        >
          {t('mcp_gateway.google.save_client')}
        </Button>
      </div>
      <p className={styles.account}>
        {account
          ? t('mcp_gateway.google.linked', {
              email: account.email,
              since: account.linkedAt || '?',
            })
          : google.clientReady
            ? t('mcp_gateway.no_account')
            : t('mcp_gateway.google.client_first')}
      </p>
      <ConnectorControls
        kind="google"
        run={run}
        busy={busy}
        disabled={google.disabled}
        unlinkKind="google"
        unlinkEnabled={account !== null}
      >
        <Button
          size="sm"
          onClick={link}
          loading={busy === 'google:link'}
          disabled={anyBusy || !google.clientReady}
        >
          {t('mcp_gateway.google.link')}
        </Button>
      </ConnectorControls>
    </ConnectorSection>
  );
}
