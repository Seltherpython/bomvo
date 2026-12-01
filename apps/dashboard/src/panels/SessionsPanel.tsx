import { Bot, Globe, Unplug } from 'lucide-react';
import { Overlay } from '@/components/layout/Overlay';
import { Dot, EmptyState, Spinner } from '@/components/ui/primitives';
import { SESSION_STATUS_META, TASK_STATUS_META } from '@/components/ui/primitives';
import { useProjectList, useSessionList, useTaskStats } from '@/stores/selectors';
import { useDataStore } from '@/stores/useDataStore';
import { useConnection } from '@/stores/useConnection';
import { focusActions } from '@/stores/useFocusStore';
import { uiActions } from '@/stores/useUiStore';
import { formatRelative } from '@/lib/time';
import { useNow } from '@/hooks/useNow';
import { useMemo } from 'react';

export function SessionsPanel() {
  const now = useNow(15_000);
  const sessions = useSessionList();
  const projects = useProjectList();
  const tasks = useDataStore((s) => s.tasks);
  const connection = useConnection();
  const stats = useTaskStats();

  const byProject = useMemo(() => {
    const map = new Map<string, typeof sessions>();
    for (const s of sessions) {
      const list = map.get(s.projectId);
      if (list) list.push(s);
      else map.set(s.projectId, [s]);
    }
    return projects
      .map((p) => ({ project: p, sessions: map.get(p.id) ?? [] }))
      .filter((g) => g.sessions.length > 0 || true);
  }, [sessions, projects]);

  const taskCounts = useMemo(() => {
    const out = new Map<string, { total: number; working: number; completed: number; failed: number }>();
    for (const t of Object.values(tasks)) {
      const c = out.get(t.sessionId) ?? { total: 0, working: 0, completed: 0, failed: 0 };
      c.total += 1;
      if (t.status === 'working' || t.status === 'completed' || t.status === 'failed') c[t.status] += 1;
      out.set(t.sessionId, c);
    }
    return out;
  }, [tasks]);

  const select = (sessionId: string) => {
    focusActions.focusSession(sessionId);
    uiActions.openInspector({ kind: 'session', id: sessionId });
    uiActions.setView('universe');
  };

  return (
    <Overlay
      title="Sessions"
      subtitle={
        <>
          {sessions.length} session{sessions.length === 1 ? '' : 's'} · {stats.total} tasks ·{' '}
          <span className="text-faint">{connection.mode === 'demo' ? 'demo data' : 'live'}</span>
        </>
      }
    >
      <div className="px-3 py-3 flex flex-col gap-5">
        {connection.loading && sessions.length === 0 ? (
          <div className="flex items-center gap-2 px-2 py-6">
            <Spinner label="Loading sessions…" />
          </div>
        ) : sessions.length === 0 ? (
          <EmptyState icon={<Globe size={28} strokeWidth={1.5} />} title="No sessions yet" description="Start a coding session with a connected agent and its island will appear here." />
        ) : (
          byProject.map(({ project, sessions: list }) => (
            <section key={project.id} aria-labelledby={`sp-${project.id}`}>
              <div className="flex items-center gap-2 px-2 pb-1.5">
                <Dot color={project.color} />
                <h3 id={`sp-${project.id}`} className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                  {project.name}
                </h3>
                <span className="text-[11px] text-faint">{list.length}</span>
              </div>
              <ul className="flex flex-col gap-1" role="list">
                {list.map((session) => {
                  const meta = SESSION_STATUS_META[session.status];
                  const counts = taskCounts.get(session.id);
                  const last = session.lastEventAt ?? session.startedAt;
                  return (
                    <li key={session.id}>
                      <button type="button" className="list-row items-start" onClick={() => select(session.id)}>
                        <span className="mt-1.5">
                          <Dot color={meta.color} pulse={session.status === 'active'} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-medium text-ink truncate">{session.name}</span>
                          <span className="flex items-center gap-1.5 text-[11.5px] text-muted mt-0.5">
                            <Bot size={11} aria-hidden="true" />
                            {session.agentName}
                            <span className="text-faint">· {meta.label}</span>
                            {session.status === 'disconnected' && (
                              <span role="img" aria-label="Agent disconnected" title="Agent disconnected" className="inline-flex">
                                <Unplug size={11} className="text-failed" aria-hidden="true" />
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-2.5 mt-1 text-[11px] text-faint tabular">
                            {counts && (
                              <span className="flex items-center gap-1.5">
                                {(['working', 'completed', 'failed'] as const).map((k) =>
                                  counts[k] > 0 ? (
                                    <span key={k} className="flex items-center gap-1">
                                      <Dot color={TASK_STATUS_META[k].color} />
                                      {counts[k]}
                                    </span>
                                  ) : null,
                                )}
                                <span>· {counts.total} tasks</span>
                              </span>
                            )}
                            <span>· last event {formatRelative(last, now)}</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </Overlay>
  );
}
