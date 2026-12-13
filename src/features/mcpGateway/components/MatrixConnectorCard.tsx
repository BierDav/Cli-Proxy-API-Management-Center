import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { mcpGatewayApi, type McpMatrixConnector } from '@/services/api/mcpGateway';
import type { RunAction } from '../useMcpGateway';
import { ConnectorControls, ConnectorSection } from './ConnectorSection';
import styles from '../McpGatewayPage.module.scss';

interface MatrixConnectorCardProps {
  matrix: McpMatrixConnector;
  run: RunAction;
  busy: string | null;
}

export function MatrixConnectorCard({ matrix, run, busy }: MatrixConnectorCardProps) {
  const { t } = useTranslation();
  const [url, setUrl] = useState(matrix.url);
  const [homeserver, setHomeserver] = useState(matrix.homeserver);
  const anyBusy = busy !== null;
  const account = matrix.account;

  const save = () =>
    void run('matrix:save', () => mcpGatewayApi.patchConnector('matrix', { url, homeserver }), {
      success: t('mcp_gateway.saved'),
    });

  const link = () =>
    void run(
      'matrix:link',
      async () => {
        const target = await mcpGatewayApi.startMatrixLink();
        window.location.assign(target);
      },
      { reload: false }
    );

  const setupLink = matrix.setupUrl ? (
    <a href={matrix.setupUrl} target="_blank" rel="noopener noreferrer" />
  ) : (
    <span />
  );

  return (
    <ConnectorSection
      title={t('mcp_gateway.matrix.title')}
      description={t('mcp_gateway.matrix.description')}
      upstream={matrix.upstream}
      linked={account !== null}
    >
      <div className={styles.fieldGrid}>
        <Input
          label={t('mcp_gateway.matrix.url')}
          placeholder="https://matrix-mcp.example.com/mcp"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        <Input
          label={t('mcp_gateway.matrix.homeserver')}
          placeholder="https://matrix.example.com"
          value={homeserver}
          onChange={(event) => setHomeserver(event.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="sm"
          onClick={save}
          loading={busy === 'matrix:save'}
          disabled={anyBusy}
        >
          {t('mcp_gateway.save')}
        </Button>
      </div>
      <p className={styles.account}>
        {account
          ? t('mcp_gateway.matrix.linked', { user: account.userId, device: account.deviceId })
          : t('mcp_gateway.no_account')}
      </p>
      <ol className={styles.steps}>
        <li>{t('mcp_gateway.matrix.step_link')}</li>
        <li>
          <Trans i18nKey="mcp_gateway.matrix.step_test" components={{ b: <b /> }} />
        </li>
        <li>
          <Trans i18nKey="mcp_gateway.matrix.step_setup" components={{ setup: setupLink }} />
        </li>
        <li>
          <Trans i18nKey="mcp_gateway.matrix.step_verify" components={{ b: <b /> }} />
        </li>
      </ol>
      <ConnectorControls
        kind="matrix"
        run={run}
        busy={busy}
        disabled={matrix.disabled}
        unlinkKind="matrix"
        unlinkEnabled={account !== null}
      >
        <Button
          size="sm"
          onClick={link}
          loading={busy === 'matrix:link'}
          disabled={anyBusy || !matrix.url || !matrix.homeserver}
        >
          {t('mcp_gateway.matrix.link')}
        </Button>
      </ConnectorControls>
    </ConnectorSection>
  );
}
