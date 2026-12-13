import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mcpGatewayApi, type McpGatewayConnectors } from '@/services/api/mcpGateway';
import { useAuthStore, useNotificationStore } from '@/stores';
import { getErrorMessage } from '@/utils/helpers';
import { formatResult } from './logic';

export interface RunOptions<T> {
  /** Notification shown after success. */
  success?: string | ((result: T) => string);
  /** Shows the result in the "last result" panel. */
  showResult?: boolean;
  /** Reloads the connectors afterwards (default true). */
  reload?: boolean;
}

export type RunAction = <T>(
  id: string,
  action: () => Promise<T>,
  options?: RunOptions<T>
) => Promise<T | undefined>;

/**
 * Connector state of the MCP gateway plus an action runner that reports errors
 * and refreshes the list, like the former standalone gateway page.
 */
export function useMcpGateway() {
  const { t } = useTranslation();
  const apiBase = useAuthStore((state) => state.apiBase);
  const managementKey = useAuthStore((state) => state.managementKey);
  const showNotification = useNotificationStore((state) => state.showNotification);

  const [data, setData] = useState<McpGatewayConnectors | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState('');

  // Guards against responses that arrive after a newer load or a connection switch.
  const loadSeq = useRef(0);
  const connectionSeq = useRef(0);

  const reload = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const next = await mcpGatewayApi.getConnectors(true);
      if (seq !== loadSeq.current) return;
      setData(next);
      setLoadError('');
    } catch (err: unknown) {
      if (seq !== loadSeq.current) return;
      setLoadError(getErrorMessage(err, t('mcp_gateway.load_failed')));
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    connectionSeq.current += 1;
    setData(null);
    void reload();
    return () => {
      loadSeq.current += 1;
      connectionSeq.current += 1;
    };
  }, [apiBase, managementKey, reload]);

  const run: RunAction = useCallback(
    async (id, action, options = {}) => {
      const connection = connectionSeq.current;
      setBusy(id);
      try {
        const result = await action();
        if (connection !== connectionSeq.current) return undefined;
        if (options.showResult) setLastResult(formatResult(result));
        const success =
          typeof options.success === 'function' ? options.success(result) : options.success;
        if (success) showNotification(success, 'success');
        if (options.reload !== false) await reload();
        return result;
      } catch (err: unknown) {
        if (connection !== connectionSeq.current) return undefined;
        const message = getErrorMessage(err, t('mcp_gateway.action_failed'));
        setLastResult(message);
        showNotification(message, 'error');
        return undefined;
      } finally {
        if (connection === connectionSeq.current) setBusy(null);
      }
    },
    [reload, showNotification, t]
  );

  return { data, loading, loadError, busy, lastResult, setLastResult, reload, run };
}
