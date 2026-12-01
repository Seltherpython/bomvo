import { useMemo } from 'react';
import { Bot, FolderKanban, Focus, GitBranch } from 'lucide-react';
import { Overlay } from '@/components/layout/Overlay';
import { Dot, EmptyState, Spinner, TASK_STATUS_META, SESSION_STATUS_META } from '@/components/ui/primitives';
import { useProjectList, useSessionList } from '@/stores/selectors';
import { useDataStore } from '@/stores/useDataStore';
import { useConnection } from '@/stores/useConnection';
import { focusActions } from '@/stores/useFocusStore';
import { uiActions } from '@/stores/useUiStore';
import { formatRelative } from '@/lib/time';
import { useNow } from '@/hooks/useNow';

export function ProjectsPanel() {
  const now = useNow(15_000);
  const projects = useProjectList();
  const sessions = useSessionList();
  const tasks = useDataStore((s) => s.tasks);
  const fileChanges = useDataStore((s) => s.fileChanges);
  const connection = useConnection();

  const stats = useMemo(() => {
    const taskStats = new Map<string, Record<string, number>>();
    const fileStats = new Map<string, { created: number; modified: number; deleted: number }>();
    for (const t of Object.values(tasks)) {
      const c = taskStats.get(t.projectId) ?? { planned: 0, working: 0, completed: 0, failed: 0, total: 0 };
      c[t.status] = (c[t.status] ?? 0) + 1;
      c.total = (c.total ?? 0) + 1;
      taskStats.set(t.projectId, c);
    }
    for (const f of Object.values(fileChanges)) {
      const c = fileStats.get(f.projectId) ?? { created: 0, modified: 0, deleted: 0 };
      c[f.kind] += 1;
      fileStats.set(f.projectId, c);
    }
    return { taskStats, fileStats };
  }, [tasks, fileChanges]);

  const sessionsByProject = useMemo(() => {
    const map = new Map<string, typeof sessions>();
    for (const s of sessions) {
      const list = map.get(s.projectId);
      if (list) list.push(s);
      else map.set(s.projectId, [s]);
    }
    return map;
  }, [sessions]);

  const focusSession = (sessionId: string) => {
    focusActions.focusSession(sessionId);
    uiActions.openInspector({ kind: 'session', id: sessionId });
    uiActions.setView('universe');
  };

  return (
    <Overlay title="Projects" subtitle={`${projects.length} project${projects.length === 1 ? '' : 's'} · ${sessions.length} sessions`}>
      <div className="px-3 py-3 flex flex-col gap-3">
        {connection.loading && projects.length === 0 ? (
          <div className="px-2 py-6">
            <Spinner label="Loading projects…" />
          </div>
        ) : projects.length === 0 ? (
          <EmptyState icon={<FolderKanban size={28} strokeWidth={1.5} />} title="No projects yet" description="Projects appear once an agent reports a session for them." />
        ) : (
          projects.map((project) => {
            const list = sessionsByProject.get(project.id) ?? [];
            const ts = stats.taskStats.get(project.id);
            const fs = stats.fileStats.get(project.id);
            const lastEvent = list.reduce((m, s) => Math.max(m, s.lastEventAt ?? s.startedAt), 0);
            return (
              <article key={project.id} className="rounded-xl border border-line bg-sunken/60 p-3.5">
                <header className="flex items-start gap-3">
                  <span className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0" style={{ background: project.color }} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-ink leading-tight">{project.name}</h3>
                    {project.description && <p className="text-[12.5px] text-muted mt-0.5">{project.description}</p>}
                    <p className="flex items-center gap-2 text-[11.5px] text-faint mt-1">
                      {project.repository && (
                        <span className="flex items-center gap-1">
                          <GitBranch size={11} aria-hidden="true" />
                          {project.repository}
                        </span>
                      )}
                      {project.language && <span>· {project.language}</span>}
                      {list.length > 0 && <span>· last event {formatRelative(lastEvent, now)}</span>}
                    </p>
                  </div>
                </header>

                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[12px]">
                  <div>
                    <div className="text-[10.5px] uppercase tracking-[0.06em] text-faint">Tasks</div>
                    <div className="flex items-center gap-2 tabular mt-0.5">
                      {(['working', 'planned', 'completed', 'failed'] as const).map((k) => (
                        <span key={k} className="flex items-center gap-1" title={`${ts?.[k] ?? 0} ${k}`}>
                          <Dot color={TASK_STATUS_META[k].color} />
                          {ts?.[k] ?? 0}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] uppercase tracking-[0.06em] text-faint">Files reported</div>
                    <div className="flex items-center gap-2 tabular mt-0.5">
                      <span className="text-completed">+{fs?.created ?? 0}</span>
                      <span className="text-info">~{fs?.modified ?? 0}</span>
                      <span className="text-failed">−{fs?.deleted ?? 0}</span>
                    </div>
                  </div>
                </div>

                {list.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-0.5" role="list" aria-label={`Sessions in ${project.name}`}>
                    {list.map((session) => (
                      <li key={session.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-hover transition-colors">
                        <Dot color={SESSION_STATUS_META[session.status].color} pulse={session.status === 'active'} />
                        <button
                          type="button"
                          onClick={() => focusSession(session.id)}
                          className="min-w-0 flex-1 text-left"
                          title={`Focus ${session.name}`}
                        >
                          <span className="block text-[13px] text-ink truncate hover:text-accent transition-colors">{session.name}</span>
                          <span className="flex items-center gap-1 text-[11px] text-faint">
                            <Bot size={10} aria-hidden="true" />
                            {session.agentName} · {SESSION_STATUS_META[session.status].label}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => focusSession(session.id)}
                          aria-label={`Focus island of ${session.name}`}
                        >
                          <Focus size={13} aria-hidden="true" />
                          Focus
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })
        )}
      </div>
    </Overlay>
  );
}
