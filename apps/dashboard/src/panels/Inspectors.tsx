import type { ReactNode } from 'react';
import { Building2, Focus, House, Bot, Clock, CheckCircle2, XCircle, CalendarClock } from 'lucide-react';
import type { Task, FileChangeKind } from '@/types/domain';
import {
  useEventsForTask,
  useFileChangesForTask,
  useProject,
  useSession,
  useTasksForSession,
  useToolActivityForTask,
} from '@/stores/selectors';
import { Badge, Button, ProgressBar, SectionTitle, StatusBadge, SessionStatusBadge, Dot } from '@/components/ui/primitives';
import { EVENT_COLOR, EventIcon } from '@/components/EventRow';
import { formatDateTime, formatDuration, formatRelative } from '@/lib/time';
import { useNow } from '@/hooks/useNow';
import { focusActions } from '@/stores/useFocusStore';
import { uiActions } from '@/stores/useUiStore';
import { TASK_STATUS_META, SESSION_STATUS_META } from '@/components/ui/primitives';

function Meta({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-faint">
        {icon}
        {label}
      </div>
      <div className="text-[13px] text-ink mt-0.5 break-words">{children}</div>
    </div>
  );
}

const KIND_META: Record<FileChangeKind, { label: string; color: string; sign: string }> = {
  created: { label: 'Created', color: 'var(--completed)', sign: '+', },
  modified: { label: 'Modified', color: 'var(--info)', sign: '~' },
  deleted: { label: 'Deleted', color: 'var(--failed)', sign: '−' },
};

/** Task → building inspection panel. Shows only what the provider reported. */
export function TaskInspector({ task }: { task: Task }) {
  const now = useNow(15_000);
  const session = useSession(task.sessionId);
  const project = useProject(task.projectId);
  const files = useFileChangesForTask(task.id);
  const tools = useToolActivityForTask(task.id);
  const events = useEventsForTask(task.id);

  const counts = { created: 0, modified: 0, deleted: 0 };
  for (const f of files) counts[f.kind] += 1;
  const status = TASK_STATUS_META[task.status];
  const duration =
    task.startedAt !== undefined && task.completedAt !== undefined ? task.completedAt - task.startedAt : undefined;

  const openSession = () => {
    if (!session) return;
    focusActions.focusSession(session.id);
    uiActions.openInspector({ kind: 'session', id: session.id });
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <header className="pl-5 pr-14 pt-5 pb-4 border-b border-line shrink-0">
        <div className="flex items-center gap-2 flex-wrap mb-2">
          <StatusBadge status={task.status} />
          <Badge>
            {task.size === 'large' ? <Building2 size={12} aria-hidden="true" /> : <House size={12} aria-hidden="true" />}
            {task.size === 'large' ? 'Office · large task' : 'House · small task'}
          </Badge>
          {task.progress !== undefined && task.status === 'working' && (
            <span className="text-[11.5px] text-muted tabular">{Math.round(task.progress * 100)}%</span>
          )}
        </div>
        <h2 className="text-[18px] font-semibold tracking-tight leading-tight text-ink">{task.title}</h2>
        {task.description && <p className="text-[13px] text-muted mt-1.5 leading-relaxed">{task.description}</p>}
        {task.status === 'working' && task.progress !== undefined && (
          <div className="mt-3">
            <ProgressBar value={task.progress} color={status.color} />
          </div>
        )}
      </header>

      <div className="scroll-y flex-1 min-h-0 px-5 py-4 flex flex-col gap-6">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Meta icon={<Bot size={12} aria-hidden="true" />} label="Agent">
            {session?.agentName ?? 'Unknown'}
            {session?.agentModel && <span className="text-faint"> · {session.agentModel}</span>}
          </Meta>
          <Meta icon={<House size={12} aria-hidden="true" />} label="Session">
            {session ? (
              <button type="button" onClick={openSession} className="text-left hover:text-accent transition-colors underline-offset-2 hover:underline">
                {session.name}
              </button>
            ) : (
              'Unknown'
            )}
          </Meta>
          <Meta icon={<Building2 size={12} aria-hidden="true" />} label="Project">
            {project?.name ?? task.projectId}
          </Meta>
          <Meta icon={<CalendarClock size={12} aria-hidden="true" />} label="Started">
            {task.startedAt !== undefined ? (
              <>
                {formatDateTime(task.startedAt)} <span className="text-faint">· {formatRelative(task.startedAt, now)}</span>
              </>
            ) : (
              <span className="text-faint">Not started</span>
            )}
          </Meta>
          <Meta
            icon={task.status === 'failed' ? <XCircle size={12} aria-hidden="true" /> : <CheckCircle2 size={12} aria-hidden="true" />}
            label={task.status === 'failed' ? 'Ended' : 'Completed'}
          >
            {task.completedAt !== undefined ? (
              <>
                {formatDateTime(task.completedAt)} <span className="text-faint">· {formatRelative(task.completedAt, now)}</span>
              </>
            ) : (
              <span className="text-faint">{task.status === 'completed' ? 'Time not reported' : '—'}</span>
            )}
          </Meta>
          <Meta icon={<Clock size={12} aria-hidden="true" />} label="Duration">
            {duration !== undefined ? formatDuration(duration) : <span className="text-faint">—</span>}
          </Meta>
        </dl>

        {task.summary && (
          <section aria-labelledby="task-summary">
            <SectionTitle>Task summary</SectionTitle>
            <p id="task-summary" className="text-[13px] leading-relaxed text-ink/90 rounded-xl border border-line bg-sunken px-3.5 py-3">
              {task.summary}
            </p>
          </section>
        )}

        <section aria-labelledby="task-errors">
          <SectionTitle>Errors {task.errors.length > 0 && <Badge>{task.errors.length}</Badge>}</SectionTitle>
          {task.errors.length === 0 ? (
            <p className="text-[12.5px] text-faint">No errors reported for this task.</p>
          ) : (
            <ul className="flex flex-col gap-2" role="list">
              {task.errors.map((err) => (
                <li key={err.id} className="rounded-xl border border-failed/40 bg-failed/10 px-3.5 py-2.5">
                  <div className="flex items-start gap-2">
                    <XCircle size={15} className="text-failed shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-[13px] text-ink leading-snug">{err.message}</p>
                      {err.detail && <p className="text-[12.5px] text-muted mt-1 leading-relaxed">{err.detail}</p>}
                      <p className="text-[11px] text-faint mt-1">
                        {formatDateTime(err.at)} · {formatRelative(err.at, now)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="task-files">
          <SectionTitle
            action={
              <span className="flex items-center gap-2 text-[11.5px] tabular">
                {(['created', 'modified', 'deleted'] as const).map((k) => (
                  <span key={k} className="flex items-center gap-1" title={KIND_META[k].label}>
                    <Dot color={KIND_META[k].color} />
                    {counts[k]}
                  </span>
                ))}
              </span>
            }
          >
            Files <span id="task-files" className="sr-only">changed</span>
          </SectionTitle>
          {files.length === 0 ? (
            <p className="text-[12.5px] text-faint">No file changes reported for this task.</p>
          ) : (
            <ul className="flex flex-col gap-1" role="list">
              {files.map((f) => (
                <li key={f.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-hover transition-colors">
                  <span className="w-4 text-center font-mono text-[12px]" style={{ color: KIND_META[f.kind].color }} aria-hidden="true">
                    {KIND_META[f.kind].sign}
                  </span>
                  <code className="font-mono text-[12px] text-ink truncate flex-1 min-w-0" title={f.path}>
                    {f.path}
                  </code>
                  <span className="text-[11px] text-faint tabular shrink-0" title={`${KIND_META[f.kind].label} ${formatDateTime(f.at)}`}>
                    {(f.insertions !== undefined || f.deletions !== undefined) && (
                      <>
                        {f.insertions !== undefined && <span className="text-completed">+{f.insertions}</span>}
                        {f.deletions !== undefined && <span className="text-failed ml-1">−{f.deletions}</span>}
                        <span className="mx-1">·</span>
                      </>
                    )}
                    {formatRelative(f.at, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="task-tools">
          <SectionTitle>Reported activity</SectionTitle>
          {tools.length === 0 ? (
            <p className="text-[12.5px] text-faint">No tool or command activity was reported for this task.</p>
          ) : (
            <ul className="flex flex-col gap-1.5" role="list" id="task-tools">
              {tools.map((t) => (
                <li key={t.id} className="rounded-lg border border-line bg-sunken px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="badge shrink-0">{t.kind}</span>
                    <code className="font-mono text-[12px] text-ink truncate flex-1 min-w-0" title={t.label}>
                      {t.label}
                    </code>
                    {t.exitCode !== undefined && (
                      <span className={`text-[11px] font-mono shrink-0 ${t.exitCode === 0 ? 'text-completed' : 'text-failed'}`}>
                        exit {t.exitCode}
                      </span>
                    )}
                  </div>
                  {t.detail && <p className="text-[12px] text-muted mt-1 font-mono break-words">{t.detail}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="task-timeline">
          <SectionTitle>Timeline</SectionTitle>
          {events.length === 0 ? (
            <p className="text-[12.5px] text-faint">No events recorded for this task yet.</p>
          ) : (
            <ol className="timeline" role="list" id="task-timeline">
              {events.map((e) => (
                <li key={e.id} className="timeline-item" style={{ ['--dot' as string]: EVENT_COLOR[e.type] }}>
                  <div className="flex items-start gap-2">
                    <EventIcon type={e.type} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] text-ink leading-snug break-words">{e.message}</p>
                      <p className="text-[11px] text-faint tabular mt-0.5">
                        {formatDateTime(e.at)} · {formatRelative(e.at, now)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <footer className="shrink-0 border-t border-line px-5 py-3 flex items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => focusActions.focusTask(task.id)}>
          <Focus size={14} aria-hidden="true" />
          Focus building
        </Button>
        {session && (
          <Button size="sm" onClick={openSession}>
            View session
          </Button>
        )}
        <span className="ml-auto text-[11.5px] text-faint">
          <kbd className="kbd">Esc</kbd> closes without moving the camera
        </span>
      </footer>
    </div>
  );
}

/** Session → planet panel: status, agent, stats and the island's buildings. */
export function SessionInspector({ sessionId }: { sessionId: string }) {
  const now = useNow(15_000);
  const session = useSession(sessionId);
  const project = useProject(session?.projectId);
  const tasks = useTasksForSession(sessionId);

  if (!session) {
    return (
      <div className="p-6 text-[13px] text-muted">
        This session is no longer reported by the data provider.
      </div>
    );
  }

  const status = SESSION_STATUS_META[session.status];
  const counts = { planned: 0, working: 0, completed: 0, failed: 0 };
  for (const t of tasks) counts[t.status] += 1;
  const duration = session.endedAt !== undefined ? session.endedAt - session.startedAt : undefined;
  const sorted = [...tasks].sort((a, b) => (b.startedAt ?? b.completedAt ?? 0) - (a.startedAt ?? a.completedAt ?? 0));

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <header className="pl-5 pr-14 pt-5 pb-4 border-b border-line shrink-0">
        <div className="flex items-center gap-2 flex-wrap mb-2">
          <SessionStatusBadge status={session.status} />
          {project && (
            <Badge color={project.color}>
              {project.name}
              {project.language ? ` · ${project.language}` : ''}
            </Badge>
          )}
        </div>
        <h2 className="text-[18px] font-semibold tracking-tight leading-tight text-ink">{session.name}</h2>
        <p className="text-[13px] text-muted mt-1">
          <Bot size={12} className="inline -mt-0.5 mr-1" aria-hidden="true" />
          {session.agentName}
          {session.agentModel ? ` · ${session.agentModel}` : ''}
        </p>
        {session.status === 'disconnected' && (
          <p className="mt-2 text-[12.5px] text-failed rounded-lg bg-failed/10 border border-failed/30 px-3 py-2">
            Agent disconnected — no events since {session.lastEventAt ? formatRelative(session.lastEventAt, now) : 'unknown'}.
            Buildings show the last reported state.
          </p>
        )}
      </header>

      <div className="scroll-y flex-1 min-h-0 px-5 py-4 flex flex-col gap-6">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Meta icon={<CalendarClock size={12} aria-hidden="true" />} label="Started">
            {formatDateTime(session.startedAt)} <span className="text-faint">· {formatRelative(session.startedAt, now)}</span>
          </Meta>
          <Meta icon={<Clock size={12} aria-hidden="true" />} label="Duration">
            {duration !== undefined ? formatDuration(duration) : session.status === 'active' ? `${formatDuration(now - session.startedAt)} so far` : '—'}
          </Meta>
          <Meta icon={<House size={12} aria-hidden="true" />} label="Tasks">
            <span className="flex items-center gap-2 tabular">
              {(['working', 'planned', 'completed', 'failed'] as const).map((k) => (
                <span key={k} className="flex items-center gap-1" title={`${counts[k]} ${k}`}>
                  <Dot color={TASK_STATUS_META[k].color} />
                  {counts[k]}
                </span>
              ))}
            </span>
          </Meta>
          <Meta icon={<Building2 size={12} aria-hidden="true" />} label="Inventory at start">
            {session.inventory ? `${session.inventory.files} files · ${session.inventory.directories} dirs` : <span className="text-faint">Not reported</span>}
          </Meta>
        </dl>

        {session.summary && (
          <section>
            <SectionTitle>Session summary</SectionTitle>
            <p className="text-[13px] leading-relaxed text-ink/90 rounded-xl border border-line bg-sunken px-3.5 py-3">{session.summary}</p>
          </section>
        )}

        <section aria-labelledby="session-buildings">
          <SectionTitle>Buildings ({tasks.length})</SectionTitle>
          {tasks.length === 0 ? (
            <p className="text-[12.5px] text-faint">No tasks reported for this session yet — the island is just land and water.</p>
          ) : (
            <ul className="flex flex-col gap-1" role="list" id="session-buildings">
              {sorted.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    className="list-row"
                    onClick={() => {
                      focusActions.focusTask(t.id);
                      uiActions.openInspector({ kind: 'task', id: t.id });
                    }}
                  >
                    <Dot color={TASK_STATUS_META[t.status].color} pulse={t.status === 'working'} />
                    {t.size === 'large' ? (
                      <Building2 size={14} className="text-faint shrink-0" aria-label="Office building" />
                    ) : (
                      <House size={14} className="text-faint shrink-0" aria-label="House" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] text-ink truncate">{t.title}</span>
                      <span className="block text-[11px] text-faint">
                        {TASK_STATUS_META[t.status].label}
                        {t.progress !== undefined && t.status === 'working' ? ` · ${Math.round(t.progress * 100)}%` : ''}
                        {t.startedAt !== undefined ? ` · ${formatRelative(t.startedAt, now)}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-[11.5px] text-faint">
          Status colour: <Dot color={status.color} className="inline-block align-middle" /> {status.label}
        </p>
      </div>

      <footer className="shrink-0 border-t border-line px-5 py-3 flex items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => focusActions.focusSession(session.id)}>
          <Focus size={14} aria-hidden="true" />
          Focus island
        </Button>
        <Button size="sm" onClick={() => uiActions.setView('activity')}>
          Session activity
        </Button>
      </footer>
    </div>
  );
}
