import type { WebhookProvider } from '@hbac/contract';
import { lazy, Suspense, useContext } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import type { AccountDialogState } from '../../hooks/use-account-dialog';
import { useMailAccounts } from '../../services/queries';
import { useGoogleSettings } from '../../services/mail-queries';
import { useWebhookChannels } from '../../services/webhook-queries';
import { CONNECT_PARAM, withSectionParam } from './account-dialog';
import { ConnectionLogo } from './connection-logos';
import { channelState, CONNECTIONS, connectionOf, emailState, googleState, type Connection, type ConnectionId, type ConnectionState, type ConnectionTone } from './connections';
import { MailSettingsPanel } from './MailSettingsPanel';
import { SectionHead } from './settings-actions';
import { WebhookWarnings } from './WebhookWarnings';

// The Google connection and the outside channels load only when their card opens (Plan AF, Plan DV).
const GooglePanel = lazy(() => import('./GooglePanel').then((m) => ({ default: m.GooglePanel })));
const WebhooksPanel = lazy(() => import('./WebhooksPanel').then((m) => ({ default: m.WebhooksPanel })));

const DOT: Record<ConnectionTone, string> = {
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  error: 'bg-rose-500',
  off: 'bg-slate-400',
  wait: 'bg-slate-300 dark:bg-slate-500',
};

function useConnect() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as AccountDialogState | null) ?? {};
  // A dialog opened from the app stands on history entries that closing goes back past, so a service's page adds one and
  // counts it. One opened by a link has none before it: the page takes that entry's place. The way back is the dialog's.
  const open = (id: ConnectionId) => {
    const search = withSectionParam(location.search, CONNECT_PARAM, id);
    if ((state.acct ?? 0) > 0) navigate({ search }, { state: { ...state, acct: (state.acct ?? 0) + 1, conn: 1 } });
    else navigate({ search }, { replace: true, state });
  };
  return { current: connectionOf(params.get(CONNECT_PARAM)), open };
}

/**
 * Cài đặt, Kết nối (Plan DW), after Kaneo's Integrations: one row for each service HBAC is joined to, in two groups, each
 * with its state in words and one button (rows since Plan DX part 5). A row opens the service's page inside the section
 * (the address keeps it, so Back returns to the list and a link opens it directly).
 */
export function ConnectionsPanel() {
  const { current, open } = useConnect();
  if (current) return <ConnectionPage connection={current} />;
  return <ConnectionsList open={open} />;
}

const GROUPS: ReadonlyArray<{ key: string; title: string; ids: readonly ConnectionId[] }> = [
  { key: 'data', title: 'Gửi mail và dữ liệu', ids: ['email', 'google'] },
  { key: 'chat', title: 'Chat và webhook', ids: ['ntfy', 'discord', 'telegram', 'webhook'] },
];

function ConnectionsList({ open }: { open: (id: ConnectionId) => void }) {
  const mail = useMailAccounts();
  const google = useGoogleSettings();
  const hooks = useWebhookChannels();
  const channels = hooks.data?.channels;

  const stateOf = (c: Connection): ConnectionState => {
    if (c.id === 'email') return emailState(mail.data?.accounts);
    if (c.id === 'google') return googleState(google.data?.source);
    return channelState(channels?.filter((ch) => ch.provider === c.provider));
  };

  const row = (c: Connection) => {
    const state = stateOf(c);
    return (
      <li key={c.id}>
        {/* The whole row is the one button: one stop for the keyboard. */}
        <button
          type="button"
          onClick={() => open(c.id)}
          data-testid={`connection-${c.id}`}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 sm:gap-3.5 sm:px-5 dark:hover:bg-navy-700/50 dark:focus-visible:ring-brand-400"
        >
          <ConnectionLogo id={c.id} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{c.label}</span>
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300" data-testid={`connection-${c.id}-state`}>
                <StateDot state={state} /> {state.text}
              </span>
            </span>
            <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-300">{c.about}</span>
          </span>
          <span className={`${ui.button.secondarySm} pointer-events-none shrink-0 border border-slate-200 bg-white sm:w-24 dark:border-navy-600 dark:bg-navy-800`}>{state.action}</span>
        </button>
      </li>
    );
  };

  return (
    <div className={ui.stack} data-testid="connections-grid">
      {hooks.data && <WebhookWarnings enabled={hooks.data.enabled} canStore={hooks.data.canStore} />}
      {GROUPS.map((group) => (
        <section key={group.key} aria-labelledby={`connections-${group.key}`} className="space-y-2">
          <h4 id={`connections-${group.key}`} className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{group.title}</h4>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-navy-700 dark:border-navy-700 dark:bg-navy-800">
            {CONNECTIONS.filter((c) => group.ids.includes(c.id)).map(row)}
          </ul>
        </section>
      ))}
    </div>
  );
}

const StateDot = ({ state }: { state: ConnectionState }) => <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT[state.tone]}`} />;

/** The state beside a page's title, in words. Each kind reads only its own service, which its page reads anyway. */
function StateBadge({ state }: { state: ConnectionState }) {
  return (
    <span className="flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1 text-[13px] font-medium text-slate-700 dark:border-navy-600 dark:text-slate-200" data-testid="connection-page-state">
      <StateDot state={state} /> {state.text}
    </span>
  );
}

function EmailBadge() {
  return <StateBadge state={emailState(useMailAccounts().data?.accounts)} />;
}

function GoogleBadge() {
  return <StateBadge state={googleState(useGoogleSettings().data?.source)} />;
}

function ChannelBadge({ provider }: { provider: WebhookProvider }) {
  return <StateBadge state={channelState(useWebhookChannels().data?.channels.filter((c) => c.provider === provider))} />;
}

/**
 * One service's page. From lg its name is the dialog's title, so the mark and the state go beside it; a phone's head says
 * Kết nối, so the page draws all three itself. The way back is the path bar (the phone's back button).
 */
function ConnectionPage({ connection }: { connection: Connection }) {
  const { title } = useContext(SectionHead);
  const logo = <ConnectionLogo id={connection.id} />;
  const badge = connection.id === 'email' ? <EmailBadge /> : connection.id === 'google' ? <GoogleBadge /> : connection.provider ? <ChannelBadge provider={connection.provider} /> : null;
  return (
    <div className={ui.stack} data-testid={`connection-page-${connection.id}`}>
      {title ? (
        <>
          {title.before && createPortal(logo, title.before)}
          {title.after && createPortal(badge, title.after)}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {logo}
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{connection.label}</h3>
          {badge}
        </div>
      )}
      {connection.id === 'email' && <MailSettingsPanel />}
      <Suspense fallback={<Spinner />}>
        {connection.id === 'google' && <GooglePanel />}
        {connection.provider && <WebhooksPanel provider={connection.provider} />}
      </Suspense>
    </div>
  );
}
