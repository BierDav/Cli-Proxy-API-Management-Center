import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import styles from '../McpGatewayPage.module.scss';

/**
 * Where accounts are linked now: each integration's plugin owns its accounts
 * as host credentials, signed in from the OAuth login page like any plugin
 * auth provider and listed with the other credentials.
 */
export function PluginAccountsCard({ supportsPlugin }: { supportsPlugin: boolean }) {
  const { t } = useTranslation();
  return (
    <Card title={t('mcp_gateway.accounts.title')}>
      <p className={styles.description}>{t('mcp_gateway.accounts.moved')}</p>
      {supportsPlugin ? (
        <ol className={styles.steps}>
          <li>
            <Trans
              i18nKey="mcp_gateway.accounts.step_install"
              components={{ plugins: <Link to="/plugins" /> }}
            />
          </li>
          <li>
            <Trans
              i18nKey="mcp_gateway.accounts.step_sign_in"
              components={{ oauth: <Link to="/oauth" /> }}
            />
          </li>
          <li>
            <Trans
              i18nKey="mcp_gateway.accounts.step_manage"
              components={{ credentials: <Link to="/auth-files" /> }}
            />
          </li>
        </ol>
      ) : (
        <p className={`${styles.description} ${styles.muted}`}>
          {t('mcp_gateway.accounts.no_plugins')}
        </p>
      )}
    </Card>
  );
}
