import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { useAuthStore } from '@/stores';
import { GatewaySettingsCard } from './components/GatewaySettingsCard';
import { PluginAccountsCard } from './components/PluginAccountsCard';
import { UpstreamsCard } from './components/UpstreamsCard';
import { useMcpGateway } from './useMcpGateway';
import styles from './McpGatewayPage.module.scss';

export function McpGatewayPage() {
  const { t } = useTranslation();
  const supportsPlugin = useAuthStore((state) => state.supportsPlugin);
  const { settings, settingsError, status, saving, loadSettings, loadStatus, saveSettings } =
    useMcpGateway();

  return (
    <div className={styles.container}>
      <h1 className={styles.pageTitle}>{t('mcp_gateway.title')}</h1>
      <p className={styles.subtitle}>
        <Trans i18nKey="mcp_gateway.subtitle" components={{ code: <code /> }} />
      </p>

      <div className={styles.content}>
        {settings ? (
          <GatewaySettingsCard
            key={`${settings.enabled}|${settings.publicUrl}`}
            settings={settings}
            saving={saving}
            onSave={(next) => void saveSettings(next)}
          />
        ) : settingsError ? (
          <Card>
            <div className={styles.errorBox}>
              <span>{t('mcp_gateway.load_failed_detail', { error: settingsError })}</span>
              <Button variant="secondary" size="sm" onClick={() => void loadSettings()}>
                {t('mcp_gateway.retry')}
              </Button>
            </div>
          </Card>
        ) : (
          <div className={styles.loading}>
            <LoadingSpinner size={28} />
          </div>
        )}
        <UpstreamsCard state={status} onRetry={() => void loadStatus()} />
        <PluginAccountsCard supportsPlugin={supportsPlugin} />
      </div>
    </div>
  );
}
