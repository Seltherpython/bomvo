import { useEffect, useRef, useState } from 'react';
import { ServerCrash, Settings2 } from 'lucide-react';
import { useDataStore } from '@/stores/useDataStore';
import { useConnection } from '@/stores/useConnection';
import { uiActions, useAnnouncementMessage, useAnnouncementNonce } from '@/stores/useUiStore';
import { settingsActions } from '@/stores/useSettingsStore';
import { Button } from '@/components/ui/primitives';

/** Loading and error cards for the data provider. Never pretends to be fine. */
export function StateOverlays() {
  const status = useDataStore((s) => s.status);
  const error = useDataStore((s) => s.error);
  const sessionCount = useDataStore((s) => Object.keys(s.sessions).length);
  const connection = useConnection();

  if (status === 'loading' && sessionCount === 0) {
    return (
      <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center" role="status" aria-live="polite">
        <div className="glass rounded-2xl px-6 py-5 flex flex-col items-center gap-3 anim-fade-up">
          <div className="relative w-14 h-14">
            <span className="absolute inset-0 rounded-full border-2 border-line-strong" />
            <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-accent animate-spin" />
            <span className="absolute inset-[18px] rounded-full bg-accent/80" />
          </div>
          <p className="text-[14px] font-medium text-ink">Charting the universe…</p>
          <p className="text-[12.5px] text-muted -mt-2">
            {connection.mode === 'demo' ? 'Loading the demo universe' : 'Fetching the snapshot from the live backend'}
          </p>
        </div>
      </div>
    );
  }

  if (status === 'error' && sessionCount === 0) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center p-6" role="alert">
        <div className="glass rounded-2xl px-6 py-5 max-w-[460px] flex flex-col gap-3 anim-fade-up">
          <div className="flex items-center gap-2 text-failed">
            <ServerCrash size={18} aria-hidden="true" />
            <h2 className="text-[15px] font-semibold text-ink">Could not load the universe</h2>
          </div>
          <p className="text-[13px] text-muted leading-relaxed break-words">{error ?? 'Unknown error'}</p>
          <p className="text-[12.5px] text-faint">
            {connection.mode === 'demo'
              ? 'The demo provider failed — this is a bug, not a connection problem.'
              : 'Live mode never falls back to demo data on its own. Fix the configuration or switch to demo explicitly.'}
          </p>
          <div className="flex gap-2 flex-wrap mt-1">
            {connection.mode === 'live' ? (
              <>
                <Button variant="primary" onClick={() => uiActions.setView('settings')}>
                  <Settings2 size={14} aria-hidden="true" />
                  Open backend settings
                </Button>
                <Button onClick={() => settingsActions.setBackend({ mode: 'demo' })}>Switch to demo data</Button>
              </>
            ) : (
              <Button variant="primary" onClick={() => settingsActions.reconnect()}>
                Retry
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return <LiveAnnouncer />;
}

const IMPORTANT: Record<string, string> = {
  task_completed: 'Task completed',
  task_failed: 'Task failed',
  error: 'Error reported',
  session_disconnected: 'Agent disconnected',
  session_ended: 'Session ended',
};

/**
 * Screen-reader only live region. Announces important events, connection
 * changes and anything the UI explicitly asks to announce.
 */
function LiveAnnouncer() {
  const events = useDataStore((s) => s.events);
  const phase = useDataStore((s) => s.connection.phase);
  const mode = useDataStore((s) => s.connection.mode);
  const announced = useAnnouncementMessage();
  const announcementNonce = useAnnouncementNonce();
  const [message, setMessage] = useState('');
  const lastSeq = useRef<number | null>(null);
  const lastPhase = useRef(phase);

  useEffect(() => {
    const newest = events[0];
    if (!newest) return;
    if (lastSeq.current === null) {
      lastSeq.current = newest.seq;
      return;
    }
    if (newest.seq <= lastSeq.current) return;
    const fresh = events.filter((e) => e.seq > (lastSeq.current ?? 0)).reverse();
    lastSeq.current = newest.seq;
    const important = fresh.find((e) => IMPORTANT[e.type]);
    if (important) setMessage(`${IMPORTANT[important.type]}: ${important.message}`);
  }, [events]);

  useEffect(() => {
    if (phase === lastPhase.current) return;
    const previous = lastPhase.current;
    lastPhase.current = phase;
    // The very first connection is expected; later changes are worth saying.
    if (previous === 'idle' || previous === 'connecting') return;
    const what = mode === 'demo' ? 'Demo data' : 'Live backend';
    switch (phase) {
      case 'error':
        setMessage(`${what} unavailable`);
        break;
      case 'reconnecting':
        setMessage(`${what} reconnecting`);
        break;
      case 'connected':
        setMessage(`${what} connected`);
        break;
      case 'disconnected':
        setMessage(`${what} disconnected`);
        break;
      default:
        break;
    }
  }, [phase, mode]);

  useEffect(() => {
    if (announced) setMessage(announced);
  }, [announced, announcementNonce]);

  return (
    <div className="sr-only" aria-live="polite" role="status">
      {message}
    </div>
  );
}
