import type { WebhookProvider } from '@hbac/contract';
import { ChevronLeft } from 'lucide-react';
import { lazy, Suspense, useContext } from 'react';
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

/** The history entry the grid opened a card on, so the card's own way back is Back (see `useConnect`). */
interface ConnectState extends AccountDialogState {
  conn?: number;
}

function useConnect() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { confirmLeave } = useContext(SectionHead);
  const state = (location.state as ConnectState | null) ?? {};
  // A dialog opened from the app stands on history entries that closing goes back past, so a card adds one and counts it.
  // One opened by a link has none before it: the card takes that entry's place.
  const open = (id: ConnectionId) => {
    const search = withSectionParam(location.search, CONNECT_PARAM, id);
    if ((state.acct ?? 0) > 0) navigate({ search }, { state: { ...state, acct: (state.acct ?? 0) + 1, conn: 1 } });
    else navigate({ search }, { replace: true, state });
  };
  // Back goes to the grid when the card was opened from it; a link that opened the card has no grid behind it to step back to.
  // Unsaved edits in the card are asked about first, as moving to another section or closing the dialog does.
  const back = () => {
    void confirmLeave().then((ok) => {
      if (!ok) return;
      if (state.conn) navigate(-1);
      else navigate({ search: withSectionParam(location.search, CONNECT_PARAM, null) }, { replace: true, state });
    });
  };
  return { current: connectionOf(params.get(CONNECT_PARAM)), open, back };
}

/**
 * Cài đặt → Kết nối (Plan DW), after Kaneo's Integrations: a grid of cards, one for each service HBAC is joined to, each
 * with its state in words and one button. A card opens its own page inside the section (the address keeps it, so Back
 * returns to the grid and a link opens it directly).
 */
export function ConnectionsPanel() {
  const { current, open, back } = useConnect();
  if (current) return <ConnectionPage connection={current} back={back} />;
  return <ConnectionsGrid open={open} />;
}

function ConnectionsGrid({ open }: { open: (id: ConnectionId) => void }) {
  const mail = useMailAccounts();
  const google = useGoogleSettings();
  const hooks = useWebhookChannels();
  const channels = hooks.data?.channels;

  const stateOf = (c: Connection): ConnectionState => {
    if (c.id === 'email') return emailState(mail.data?.accounts);
    if (c.id === 'google') return googleState(google.data?.source);
    return channelState(channels?.filter((ch) => ch.provider === c.provider));
  };

  return (
    <div className={ui.stack} data-testid="connections-grid">
      {hooks.data && <WebhookWarnings enabled={hooks.data.enabled} canStore={hooks.data.canStore} />}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CONNECTIONS.map((c) => {
          const state = stateOf(c);
          return (
            <li key={c.id} className="flex">
              <button
                type="button"
                onClick={() => open(c.id)}
                data-testid={`connection-${c.id}`}
                className="flex w-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-navy-700 dark:bg-navy-800 dark:hover:border-brand-400 dark:focus-visible:ring-brand-400"
              >
                <span className="flex items-center gap-3">
                  <ConnectionLogo id={c.id} />
                  <span className="min-w-0 text-[15px] font-bold text-slate-900 dark:text-slate-100">{c.label}</span>
                </span>
                <span className="block flex-1 text-[13px] leading-5 text-slate-600 dark:text-slate-300">{c.about}</span>
                <span className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-slate-700 dark:text-slate-200" data-testid={`connection-${c.id}-state`}>
                    <StateDot state={state} />
                    <span className="truncate">{state.text}</span>
                  </span>
                  <span className={`${ui.button.secondarySm} pointer-events-none shrink-0 border border-slate-200 bg-white dark:border-navy-600 dark:bg-navy-800`}>{state.action}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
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

function ConnectionPage({ connection, back }: { connection: Connection; back: () => void }) {
  return (
    <div className={ui.stack} data-testid={`connection-page-${connection.id}`}>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={back} className={`${ui.button.secondarySm} border border-slate-200 bg-white dark:border-navy-600 dark:bg-navy-800`}>
          <ChevronLeft size={16} aria-hidden /> Kết nối
        </button>
        <h3 className="flex items-center gap-2.5 text-base font-bold text-slate-900 dark:text-slate-100">
          <ConnectionLogo id={connection.id} /> {connection.label}
        </h3>
        {connection.id === 'email' && <EmailBadge />}
        {connection.id === 'google' && <GoogleBadge />}
        {connection.provider && <ChannelBadge provider={connection.provider} />}
      </div>
      {connection.id === 'email' && <MailSettingsPanel />}
      <Suspense fallback={<Spinner />}>
        {connection.id === 'google' && <GooglePanel />}
        {connection.provider && <WebhooksPanel provider={connection.provider} />}
      </Suspense>
    </div>
  );
}
