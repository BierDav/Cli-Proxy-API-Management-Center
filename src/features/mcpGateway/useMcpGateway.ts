import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  mcpGatewayApi,
  type McpGatewaySettings,
  type McpGatewayStatus,
} from '@/services/api/mcpGateway';
import { useAuthStore, useNotificationStore } from '@/stores';
import { getErrorMessage } from '@/utils/helpers';
import { isStatusUnsupported } from './logic';

/** Status of the upstream list: loaded, not offered by this backend, or failed. */
export type McpStatusState =
  | { kind: 'loading' }
  | { kind: 'ready'; status: McpGatewayStatus }
  | { kind: 'unsupported' }
  | { kind: 'error'; message: string };

/**
 * Gateway settings and upstream status. Each loads on its own, so a backend
 * without the status route still shows its settings.
 */
export function useMcpGateway() {
  const { t } = useTranslation();
  const apiBase = useAuthStore((state) => state.apiBase);
  const managementKey = useAuthStore((state) => state.managementKey);
  const showNotification = useNotificationStore((state) => state.showNotification);

  const [settings, setSettings] = useState<McpGatewaySettings | null>(null);
  const [settingsError, setSettingsError] = useState('');
  const [status, setStatus] = useState<McpStatusState>({ kind: 'loading' });
  const [saving, setSaving] = useState(false);

  // Guards against responses that arrive after a newer load or a connection switch.
  const settingsSeq = useRef(0);
  const statusSeq = useRef(0);
  const connectionSeq = useRef(0);

  const loadSettings = useCallback(async () => {
    const seq = ++settingsSeq.current;
    setSettingsError('');
    try {
      const next = await mcpGatewayApi.getSettings();
      if (seq === settingsSeq.current) setSettings(next);
    } catch (err: unknown) {
      if (seq !== settingsSeq.current) return;
      setSettingsError(getErrorMessage(err, t('mcp_gateway.load_failed')));
    }
  }, [t]);

  const loadStatus = useCallback(async () => {
    const seq = ++statusSeq.current;
    setStatus((current) => (current.kind === 'ready' ? current : { kind: 'loading' }));
    try {
      const next = await mcpGatewayApi.getStatus();
      if (seq === statusSeq.current) setStatus({ kind: 'ready', status: next });
    } catch (err: unknown) {
      if (seq !== statusSeq.current) return;
      setStatus(
        isStatusUnsupported(err)
          ? { kind: 'unsupported' }
          : { kind: 'error', message: getErrorMessage(err, t('mcp_gateway.load_failed')) }
      );
    }
  }, [t]);

  useEffect(() => {
    connectionSeq.current += 1;
    setSettings(null);
    setStatus({ kind: 'loading' });
    setSaving(false);
    void loadSettings();
    void loadStatus();
    return () => {
      settingsSeq.current += 1;
      statusSeq.current += 1;
      connectionSeq.current += 1;
    };
  }, [apiBase, managementKey, loadSettings, loadStatus]);

  const saveSettings = useCallback(
    async (next: McpGatewaySettings) => {
      const connection = connectionSeq.current;
      setSaving(true);
      try {
        await mcpGatewayApi.saveSettings(next);
        if (connection !== connectionSeq.current) return;
        showNotification(t('mcp_gateway.saved'), 'success');
      } catch (err: unknown) {
        if (connection !== connectionSeq.current) return;
        showNotification(getErrorMessage(err, t('mcp_gateway.action_failed')), 'error');
      } finally {
        if (connection === connectionSeq.current) {
          // The form stays disabled until the reload, which resets its drafts.
          await Promise.all([loadSettings(), loadStatus()]);
          if (connection === connectionSeq.current) setSaving(false);
        }
      }
    },
    [loadSettings, loadStatus, showNotification, t]
  );

  return { settings, settingsError, status, saving, loadSettings, loadStatus, saveSettings };
}
