import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import type { McpGatewaySettings } from '@/services/api/mcpGateway';
import styles from '../McpGatewayPage.module.scss';

interface GatewaySettingsCardProps {
  settings: McpGatewaySettings;
  saving: boolean;
  onSave: (settings: McpGatewaySettings) => void;
}

export function GatewaySettingsCard({ settings, saving, onSave }: GatewaySettingsCardProps) {
  const { t } = useTranslation();
  // Drafts reset whenever the saved values change (the parent keys this card by them).
  const [enabled, setEnabled] = useState(settings.enabled);
  const [publicUrl, setPublicUrl] = useState(settings.publicUrl);

  return (
    <Card
      title={
        <span className={styles.cardTitle}>
          <span>{t('mcp_gateway.gateway.title')}</span>
          <span
            className={`${styles.badge} ${settings.enabled ? styles.badgeSuccess : styles.badgeWarning}`}
          >
            {settings.enabled ? t('mcp_gateway.gateway.serving') : t('mcp_gateway.gateway.off')}
          </span>
        </span>
      }
    >
      <div className={styles.checks}>
        <ToggleSwitch
          checked={enabled}
          onChange={setEnabled}
          disabled={saving}
          label={<Trans i18nKey="mcp_gateway.gateway.serve" components={{ code: <code /> }} />}
        />
      </div>
      <Input
        label={t('mcp_gateway.gateway.public_url')}
        hint={t('mcp_gateway.gateway.public_url_hint')}
        placeholder="https://proxy.example.com"
        value={publicUrl}
        onChange={(event) => setPublicUrl(event.target.value)}
        disabled={saving}
        autoComplete="off"
        spellCheck={false}
      />
      <div className={styles.actions}>
        <Button onClick={() => onSave({ enabled, publicUrl })} loading={saving} disabled={saving}>
          {t('mcp_gateway.save')}
        </Button>
      </div>
    </Card>
  );
}
