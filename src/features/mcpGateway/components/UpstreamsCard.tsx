import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { McpUpstreamStatus } from '@/services/api/mcpGateway';
import { KNOWN_UPSTREAM_STATES, sortUpstreams, upstreamTone, type UpstreamTone } from '../logic';
import type { McpStatusState } from '../useMcpGateway';
import styles from '../McpGatewayPage.module.scss';

const TONE_CLASS: Record<UpstreamTone, string> = {
  muted: '',
  success: styles.badgeSuccess,
  warning: styles.badgeWarning,
  error: styles.badgeError,
};

export function UpstreamBadge({ upstream }: { upstream: McpUpstreamStatus }) {
  const { t } = useTranslation();
  const known = (KNOWN_UPSTREAM_STATES as readonly string[]).includes(upstream.state);
  const state = known ? t(`mcp_gateway.status.states.${upstream.state}`) : upstream.state;
  const label = upstream.toolCount
    ? t('mcp_gateway.status.state_with_tools', { state, tools: upstream.toolCount })
    : state;
  return (
    <span
      className={`${styles.badge} ${TONE_CLASS[upstreamTone(upstream.state)]}`.trim()}
      title={upstream.lastError || undefined}
    >
      {label}
    </span>
  );
}

interface UpstreamsCardProps {
  state: McpStatusState;
  onRetry: () => void;
}

/** Every upstream the gateway serves: plugin servers and configured upstreams. */
export function UpstreamsCard({ state, onRetry }: UpstreamsCardProps) {
  const { t } = useTranslation();
  const refresh = (
    <Button variant="secondary" size="sm" onClick={onRetry} disabled={state.kind === 'loading'}>
      {t('mcp_gateway.refresh')}
    </Button>
  );

  let body;
  if (state.kind === 'loading') {
    body = (
      <div className={styles.loading}>
        <LoadingSpinner size={24} />
      </div>
    );
  } else if (state.kind === 'unsupported') {
    body = (
      <p className={`${styles.description} ${styles.muted}`}>
        {t('mcp_gateway.upstreams.unsupported')}
      </p>
    );
  } else if (state.kind === 'error') {
    body = (
      <p className={styles.lastError}>
        {t('mcp_gateway.upstreams.load_failed', { error: state.message })}
      </p>
    );
  } else if (state.status.upstreams.length === 0) {
    body = (
      <p className={`${styles.description} ${styles.muted}`}>{t('mcp_gateway.upstreams.empty')}</p>
    );
  } else {
    body = (
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{t('mcp_gateway.upstreams.name')}</th>
              <th scope="col">{t('mcp_gateway.upstreams.source')}</th>
              <th scope="col">{t('mcp_gateway.upstreams.state')}</th>
              <th scope="col">{t('mcp_gateway.upstreams.protocol')}</th>
            </tr>
          </thead>
          <tbody>
            {sortUpstreams(state.status.upstreams).map((upstream) => (
              <tr key={upstream.name}>
                <td>
                  <code>{upstream.name}__*</code>
                </td>
                <td>
                  {upstream.plugin
                    ? t('mcp_gateway.upstreams.source_plugin')
                    : t('mcp_gateway.upstreams.source_config', {
                        transport: upstream.transport || '–',
                      })}
                </td>
                <td>
                  <UpstreamBadge upstream={upstream} />
                  {upstream.lastError && (
                    <p className={styles.lastError}>
                      {t('mcp_gateway.last_error', { error: upstream.lastError })}
                    </p>
                  )}
                </td>
                <td>{upstream.protocol || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <Card title={t('mcp_gateway.upstreams.title')} extra={refresh}>
      <p className={styles.description}>{t('mcp_gateway.upstreams.description')}</p>
      {body}
    </Card>
  );
}
