import { useMemo, useState } from 'react';
import { Activity as ActivityIcon } from 'lucide-react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react';
import { Overlay } from '@/components/layout/Overlay';
import { Dot, EmptyState, IconButton, Spinner } from '@/components/ui/primitives';
import { EventRow } from '@/components/EventRow';
import { useEvents, useSessionList } from '@/stores/selectors';
import { useConnection } from '@/stores/useConnection';
import { focusActions } from '@/stores/useFocusStore';
import { uiActions } from '@/stores/useUiStore';
import { useNow } from '@/hooks/useNow';
import type { ActivityEvent, ActivityType } from '@/types/domain';

type Filter = 'all' | 'files' | 'tasks' | 'errors' | 'sessions' | 'tools';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'files', label: 'Files' },
  { id: 'tools', label: 'Commands' },
  { id: 'errors', label: 'Errors' },
  { id: 'sessions', label: 'Sessions' },
];

const TYPE_FILTER: Record<ActivityType, Filter> = {
  session_started: 'sessions',
  session_ended: 'sessions',
  session_disconnected: 'sessions',
  session_reconnected: 'sessions',
  task_planned: 'tasks',
  task_started: 'tasks',
  task_completed: 'tasks',
  task_failed: 'errors',
  progress: 'tasks',
  file_created: 'files',
  file_modified: 'files',
  file_deleted: 'files',
  tool_activity: 'tools',
  error: 'errors',
};

export function ActivityPanel() {
  const now = useNow(10_000);
  const all = useEvents(400);
  const sessions = useSessionList();
  const connection = useConnection();
  const [filter, setFilter] = useState<Filter>('all');
  const [sessionFilter, setSessionFilter] = useState<string>('all');
  const [newestFirst, setNewestFirst] = useState(true);

  const events = useMemo(() => {
    const filtered = all.filter(
      (e) =>
        (filter === 'all' || TYPE_FILTER[e.type] === filter) &&
        (sessionFilter === 'all' || e.sessionId === sessionFilter),
    );
    return newestFirst ? filtered : [...filtered].reverse();
  }, [all, filter, sessionFilter, newestFirst]);

  const open = (event: ActivityEvent) => {
    if (event.taskId) {
      focusActions.focusTask(event.taskId);
      uiActions.openInspector({ kind: 'task', id: event.taskId });
    } else if (event.sessionId) {
      focusActions.focusSession(event.sessionId);
      uiActions.openInspector({ kind: 'session', id: event.sessionId });
    }
  };

  return (
    <Overlay
      title="Activity"
      subtitle={
        <span className="flex items-center gap-2">
          <Dot color={connection.tone === 'ok' ? 'var(--status-completed)' : connection.tone === 'warn' ? 'var(--status-working)' : 'var(--status-failed)'} pulse={connection.phase === 'connected' || connection.phase === 'reconnecting'} />
          {connection.mode === 'demo' ? 'Simulated feed' : 'Live feed'} · {connection.label} ·{' '}
          {newestFirst ? 'newest first' : 'oldest first'}
        </span>
      }
    >
      <div className="sticky top-0 z-[1] bg-elev/95 backdrop-blur-md border-b border-line px-3 py-2.5 flex flex-wrap items-center gap-2">
        <div className="segmented" role="group" aria-label="Filter events">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <IconButton
          label={newestFirst ? 'Show oldest first' : 'Show newest first'}
          className="ml-auto"
          onClick={() => setNewestFirst((v) => !v)}
        >
          {newestFirst ? <ArrowDownWideNarrow size={15} aria-hidden="true" /> : <ArrowUpNarrowWide size={15} aria-hidden="true" />}
        </IconButton>
        <label className="flex items-center gap-2 text-[12px] text-muted">
          <span className="sr-only sm:not-sr-only">Session</span>
          <select className="input select h-7 text-[12px] w-auto max-w-[200px]" value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)}>
            <option value="all">All sessions</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="px-2 py-2">
        {connection.loading && events.length === 0 ? (
          <div className="px-2 py-6">
            <Spinner label="Loading activity…" />
          </div>
        ) : events.length === 0 ? (
          <EmptyState icon={<ActivityIcon size={28} strokeWidth={1.5} />} title="No events match" description="Try another filter, or wait for the agent to report something." />
        ) : (
          <ol className="flex flex-col gap-0.5" role="list">
            {events.map((event) => (
              <li key={event.id} className="anim-fade">
                <EventRow event={event} now={now} onClick={event.taskId || event.sessionId ? () => open(event) : undefined} />
              </li>
            ))}
          </ol>
        )}
      </div>
    </Overlay>
  );
}
