import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Collapsible } from '@/components/ui/Collapsible';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import type {
  McpConnectorKind,
  McpLinkableKind,
  McpTestResult,
  McpUpstream,
} from '@/services/api/mcpGateway';
import { mcpGatewayApi } from '@/services/api/mcpGateway';
import { useNotificationStore } from '@/stores';
import { describeUpstream, formatResult, type UpstreamTone } from '../logic';
import type { RunAction } from '../useMcpGateway';
import styles from '../McpGatewayPage.module.scss';

const TONE_CLASS: Record<UpstreamTone, string> = {
  muted: '',
  success: styles.badgeSuccess,
  warning: styles.badgeWarning,
  error: styles.badgeError,
};

const KNOWN_STATES = ['idle', 'connected', 'disconnected', 'error', 'closed'];

export function UpstreamBadge({ upstream, linked }: { upstream: McpUpstream; linked: boolean }) {
  const { t } = useTranslation();
  const badge = describeUpstream(upstream, linked);
  let label: string;
  if (badge.labelKey === 'state') {
    const state = KNOWN_STATES.includes(badge.state)
      ? t(`mcp_gateway.status.states.${badge.state}`)
      : badge.state;
    label = badge.toolCount
      ? t('mcp_gateway.status.state_with_tools', { state, tools: badge.toolCount })
      : state;
  } else {
    label = t(`mcp_gateway.status.${badge.labelKey}`);
  }
  return (
    <span
      className={`${styles.badge} ${TONE_CLASS[badge.tone]}`.trim()}
      title={upstream.status?.lastError || undefined}
    >
      {label}
    </span>
  );
}

interface ConnectorSectionProps {
  title: ReactNode;
  description?: ReactNode;
  upstream: McpUpstream;
  linked: boolean;
}

/** A connector card: title with status badge, body, then tools and the last upstream error. */
export function ConnectorSection({
  title,
  description,
  upstream,
  linked,
  children,
}: PropsWithChildren<ConnectorSectionProps>) {
  const { t } = useTranslation();
  const lastError = linked ? upstream.status?.lastError : '';
  return (
    <Card
      title={
        <span className={styles.cardTitle}>
          <span>{title}</span>
          <UpstreamBadge upstream={upstream} linked={linked} />
        </span>
      }
    >
      {description && <p className={styles.description}>{description}</p>}
      {children}
      {upstream.tools.length > 0 && (
        <Collapsible
          className={styles.upstreamDetails}
          label={t('mcp_gateway.tools_label')}
          hint={t('mcp_gateway.tools_count', { tools: upstream.tools.length })}
        >
          <div className={styles.tools}>
            {upstream.tools.map((tool) => (
              <code key={tool}>{tool}</code>
            ))}
          </div>
        </Collapsible>
      )}
      {lastError && (
        <p className={styles.lastError}>{t('mcp_gateway.last_error', { error: lastError })}</p>
      )}
    </Card>
  );
}

interface ConnectorControlsProps {
  kind: McpConnectorKind;
  run: RunAction;
  busy: string | null;
  /** Shown as a toggle when the connector can be disabled. */
  disabled?: boolean;
  /** Shown as an unlink button when set. */
  unlinkKind?: McpLinkableKind;
  unlinkEnabled?: boolean;
  testLabel?: string;
  children?: ReactNode;
}

/** Test, disable and unlink controls shared by the connectors, plus the test result. */
export function ConnectorControls({
  kind,
  run,
  busy,
  disabled,
  unlinkKind,
  unlinkEnabled = true,
  testLabel,
  children,
}: ConnectorControlsProps) {
  const { t } = useTranslation();
  const showConfirmation = useNotificationStore((state) => state.showConfirmation);
  const showNotification = useNotificationStore((state) => state.showNotification);
  const [testResult, setTestResult] = useState<McpTestResult | null>(null);
  const anyBusy = busy !== null;

  const handleTest = async () => {
    const result = await run(`${kind}:test`, () => mcpGatewayApi.test(kind), {
      showResult: true,
    });
    if (!result) return;
    setTestResult(result);
    if (result.isError) {
      showNotification(t('mcp_gateway.test_error', { tool: result.tool }), 'warning');
    } else {
      showNotification(t('mcp_gateway.test_ok', { tool: result.tool }), 'success');
    }
  };

  const handleUnlink = () => {
    if (!unlinkKind) return;
    showConfirmation({
      title: t('mcp_gateway.unlink'),
      message: t('mcp_gateway.unlink_confirm', { name: t(`mcp_gateway.kinds.${unlinkKind}`) }),
      confirmText: t('mcp_gateway.unlink'),
      variant: 'danger',
      onConfirm: async () => {
        setTestResult(null);
        await run(`${kind}:unlink`, () => mcpGatewayApi.unlink(unlinkKind), {
          success: t('mcp_gateway.unlinked'),
        });
      },
    });
  };

  return (
    <>
      <div className={styles.actions}>
        {children}
        <Button
          variant="secondary"
          size="sm"
          onClick={handleTest}
          loading={busy === `${kind}:test`}
          disabled={anyBusy}
        >
          {testLabel ?? t('mcp_gateway.test')}
        </Button>
        {disabled !== undefined && (
          <ToggleSwitch
            checked={disabled}
            disabled={anyBusy}
            label={t('mcp_gateway.disabled')}
            onChange={(value) =>
              void run(
                `${kind}:disabled`,
                () => mcpGatewayApi.patchConnector(kind, { disabled: value }),
                { success: t('mcp_gateway.saved') }
              )
            }
          />
        )}
        {unlinkKind && (
          <>
            <span className={styles.actionsSpacer} />
            <Button
              variant="danger"
              size="sm"
              onClick={handleUnlink}
              loading={busy === `${kind}:unlink`}
              disabled={anyBusy || !unlinkEnabled}
            >
              {t('mcp_gateway.unlink')}
            </Button>
          </>
        )}
      </div>
      {testResult && (
        <div>
          <div className={styles.resultHeader}>
            <span
              className={`${styles.badge} ${testResult.isError ? styles.badgeError : styles.badgeSuccess}`}
            >
              {testResult.isError ? t('mcp_gateway.test_failed') : t('mcp_gateway.test_passed')}
            </span>
            <code>{testResult.tool}</code>
          </div>
          <pre className={styles.result}>
            {testResult.text ||
              (testResult.structured != null ? formatResult(testResult.structured) : '–')}
          </pre>
        </div>
      )}
    </>
  );
}
