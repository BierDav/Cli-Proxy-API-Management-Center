import { useEffect, useRef } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Collapsible } from '@/components/ui/Collapsible';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { useNotificationStore } from '@/stores';
import { ConnectorControls, ConnectorSection } from './components/ConnectorSection';
import { GatewaySettingsCard } from './components/GatewaySettingsCard';
import { GoogleConnectorCard } from './components/GoogleConnectorCard';
import { MailboxConnectorCard } from './components/MailboxConnectorCard';
import { MatrixConnectorCard } from './components/MatrixConnectorCard';
import { MoodleConnectorCard } from './components/MoodleConnectorCard';
import { parseLinkedParam } from './logic';
import { useMcpGateway } from './useMcpGateway';
import styles from './McpGatewayPage.module.scss';

export function McpGatewayPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const showNotification = useNotificationStore((state) => state.showNotification);
  const { data, loading, loadError, busy, lastResult, reload, run } = useMcpGateway();

  // After an OAuth/SSO sign-in the backend redirects to #/mcp-gateway?linked=<kind>.
  const linkedHandled = useRef(false);
  useEffect(() => {
    if (linkedHandled.current || !searchParams.has('linked')) return;
    linkedHandled.current = true;
    const kind = parseLinkedParam(searchParams.get('linked'));
    if (kind) {
      showNotification(
        t('mcp_gateway.linked_notice', { name: t(`mcp_gateway.kinds.${kind}`) }),
        'success'
      );
      void reload();
    }
    const next = new URLSearchParams(searchParams);
    next.delete('linked');
    setSearchParams(next, { replace: true, state: location.state });
  }, [location.state, reload, searchParams, setSearchParams, showNotification, t]);

  return (
    <div className={styles.container}>
      <h1 className={styles.pageTitle}>{t('mcp_gateway.title')}</h1>
      <p className={styles.subtitle}>
        <Trans i18nKey="mcp_gateway.subtitle" components={{ code: <code /> }} />
      </p>

      {!data && loading && (
        <div className={styles.loading}>
          <LoadingSpinner size={28} />
        </div>
      )}

      {!data && !loading && loadError && (
        <Card>
          <div className={styles.errorBox}>
            <span>{t('mcp_gateway.load_failed_detail', { error: loadError })}</span>
            <Button variant="secondary" size="sm" onClick={() => void reload()}>
              {t('mcp_gateway.retry')}
            </Button>
          </div>
        </Card>
      )}

      {data && (
        <div className={styles.content}>
          <GatewaySettingsCard
            key={`${data.enabled}|${data.publicUrl}`}
            data={data}
            run={run}
            busy={busy}
          />
          <GoogleConnectorCard
            key={`google|${data.google.clientId}`}
            google={data.google}
            run={run}
            busy={busy}
          />
          <MailboxConnectorCard mailbox={data.mailbox} run={run} busy={busy} />
          <MatrixConnectorCard
            key={`matrix|${data.matrix.url}|${data.matrix.homeserver}`}
            matrix={data.matrix}
            run={run}
            busy={busy}
          />
          <MoodleConnectorCard moodle={data.moodle} run={run} busy={busy} />
          <ConnectorSection
            title={t('mcp_gateway.hub.title')}
            description={t('mcp_gateway.hub.description')}
            upstream={data.hub.upstream}
            linked={data.hub.upstream.status !== null}
          >
            <ConnectorControls
              kind="hub"
              run={run}
              busy={busy}
              testLabel={t('mcp_gateway.hub.test')}
            />
          </ConnectorSection>
          <Card>
            <Collapsible label={t('mcp_gateway.last_result')}>
              <pre className={styles.result}>{lastResult || '–'}</pre>
            </Collapsible>
          </Card>
        </div>
      )}
    </div>
  );
}
