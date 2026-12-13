import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { mcpGatewayApi, type McpGatewayConnectors } from '@/services/api/mcpGateway';
import type { RunAction } from '../useMcpGateway';
import styles from '../McpGatewayPage.module.scss';

interface GatewaySettingsCardProps {
  data: McpGatewayConnectors;
  run: RunAction;
  busy: string | null;
}

export function GatewaySettingsCard({ data, run, busy }: GatewaySettingsCardProps) {
  const { t } = useTranslation();
  // Drafts reset whenever the saved values change (the parent keys this card by them).
  const [enabled, setEnabled] = useState(data.enabled);
  const [publicUrl, setPublicUrl] = useState(data.publicUrl);

  const save = () =>
    void run('gateway:save', () => mcpGatewayApi.patchConnector('hub', { enabled, publicUrl }), {
      success: t('mcp_gateway.saved'),
    });

  return (
    <Card
      title={
        <span className={styles.cardTitle}>
          <span>{t('mcp_gateway.gateway.title')}</span>
          <span
            className={`${styles.badge} ${data.enabled ? styles.badgeSuccess : styles.badgeWarning}`}
          >
            {data.enabled ? t('mcp_gateway.gateway.serving') : t('mcp_gateway.gateway.off')}
          </span>
        </span>
      }
    >
      <div className={styles.checks}>
        <ToggleSwitch
          checked={enabled}
          onChange={setEnabled}
          disabled={busy !== null}
          label={<Trans i18nKey="mcp_gateway.gateway.serve" components={{ code: <code /> }} />}
        />
      </div>
      <Input
        label={t('mcp_gateway.gateway.public_url')}
        hint={t('mcp_gateway.gateway.public_url_hint')}
        placeholder="https://admin.example.com"
        value={publicUrl}
        onChange={(event) => setPublicUrl(event.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
      <div className={styles.actions}>
        <Button onClick={save} loading={busy === 'gateway:save'} disabled={busy !== null}>
          {t('mcp_gateway.save')}
        </Button>
      </div>
    </Card>
  );
}
