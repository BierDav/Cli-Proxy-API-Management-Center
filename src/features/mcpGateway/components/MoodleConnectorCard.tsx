import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Collapsible } from '@/components/ui/Collapsible';
import { Input } from '@/components/ui/Input';
import {
  mcpGatewayApi,
  type McpMoodleConnector,
  type McpMoodleStart,
  type McpMoodleTokenRequest,
} from '@/services/api/mcpGateway';
import type { RunAction } from '../useMcpGateway';
import { ConnectorControls, ConnectorSection } from './ConnectorSection';
import styles from '../McpGatewayPage.module.scss';

interface MoodleConnectorCardProps {
  moodle: McpMoodleConnector;
  run: RunAction;
  busy: string | null;
}

export function MoodleConnectorCard({ moodle, run, busy }: MoodleConnectorCardProps) {
  const { t } = useTranslation();
  const account = moodle.account;
  const [site, setSite] = useState(account?.url ?? '');
  const [start, setStart] = useState<McpMoodleStart | null>(null);
  const [callbackUrl, setCallbackUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const anyBusy = busy !== null;

  const startSignIn = async () => {
    const result = await run('moodle:start', () => mcpGatewayApi.startMoodleLink(site), {
      showResult: true,
      reload: false,
    });
    if (!result) return;
    setStart(result);
    if (result.site) setSite(result.site);
  };

  const save = async (id: string, request: McpMoodleTokenRequest) => {
    const result = await run(id, () => mcpGatewayApi.saveMoodleToken(request), {
      showResult: true,
      success: t('mcp_gateway.moodle.linked_notice'),
    });
    if (!result) return;
    setStart(null);
    setCallbackUrl('');
    setPassword('');
    setToken('');
  };

  const finishSso = () => {
    if (start?.mode !== 'sso') return;
    void save('moodle:finish', { site, state: start.state, callbackUrl });
  };

  return (
    <ConnectorSection
      title={t('mcp_gateway.moodle.title')}
      description={t('mcp_gateway.moodle.description')}
      upstream={moodle.upstream}
      linked={account !== null}
    >
      <p className={styles.account}>
        {account
          ? t('mcp_gateway.moodle.linked', { name: account.fullName || '?', url: account.url })
          : t('mcp_gateway.no_account')}
      </p>
      <div className={styles.fieldGrid}>
        <Input
          label={t('mcp_gateway.moodle.site')}
          placeholder="https://elearning.example.edu"
          value={site}
          onChange={(event) => {
            setSite(event.target.value);
            setStart(null);
          }}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div className={styles.actions}>
        <Button
          size="sm"
          onClick={() => void startSignIn()}
          loading={busy === 'moodle:start'}
          disabled={anyBusy || !site.trim()}
        >
          {t('mcp_gateway.moodle.sign_in')}
        </Button>
      </div>

      {start?.mode === 'sso' && (
        <div className={styles.section}>
          <ol className={styles.steps}>
            <li>
              <Trans
                i18nKey="mcp_gateway.moodle.sso_open"
                components={{
                  launch: <a href={start.url} target="_blank" rel="noopener noreferrer" />,
                }}
              />
            </li>
            <li>
              <Trans
                i18nKey="mcp_gateway.moodle.sso_paste"
                components={{ code: <code />, em: <em /> }}
              />
            </li>
          </ol>
          <div className={styles.fieldGrid}>
            <Input
              label={t('mcp_gateway.moodle.callback')}
              placeholder="moodlemobile://token=…"
              value={callbackUrl}
              onChange={(event) => setCallbackUrl(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className={styles.actions}>
            <Button
              size="sm"
              onClick={finishSso}
              loading={busy === 'moodle:finish'}
              disabled={anyBusy || !callbackUrl.trim()}
            >
              {t('mcp_gateway.save')}
            </Button>
          </div>
        </div>
      )}

      {start?.mode === 'password' && (
        <div className={styles.section}>
          <div className={styles.fieldGrid}>
            <Input
              label={t('mcp_gateway.moodle.username')}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
            />
            <Input
              label={t('mcp_gateway.moodle.password')}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </div>
          <div className={styles.actions}>
            <Button
              size="sm"
              onClick={() => void save('moodle:finish', { site, username, password })}
              loading={busy === 'moodle:finish'}
              disabled={anyBusy || !username.trim()}
            >
              {t('mcp_gateway.save')}
            </Button>
          </div>
        </div>
      )}

      <Collapsible className={styles.upstreamDetails} label={t('mcp_gateway.moodle.token_toggle')}>
        <div className={styles.fieldGrid}>
          <Input
            label={t('mcp_gateway.moodle.token')}
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            autoComplete="off"
          />
        </div>
        <div className={styles.actions}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void save('moodle:token', { site, token })}
            loading={busy === 'moodle:token'}
            disabled={anyBusy || !token.trim() || !site.trim()}
          >
            {t('mcp_gateway.moodle.save_token')}
          </Button>
        </div>
      </Collapsible>

      <ConnectorControls
        kind="moodle"
        run={run}
        busy={busy}
        disabled={moodle.disabled}
        unlinkKind="moodle"
        unlinkEnabled={account !== null}
      />
    </ConnectorSection>
  );
}
