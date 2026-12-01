import { ChevronRight, Maximize2 } from 'lucide-react';
import { focusActions, useFocus } from '@/stores/useFocusStore';
import { uiActions } from '@/stores/useUiStore';
import { useConnection } from '@/stores/useConnection';
import { useDataStore } from '@/stores/useDataStore';
import { TASK_STATUS_META, Dot } from '@/components/ui/primitives';

/**
 * Breadcrumbs for the current camera focus: Universe › project › session › task.
 * Every crumb is a button that flies the camera there.
 */
export function TopBar() {
  const focus = useFocus();
  const connection = useConnection();
  const task = useDataStore((s) => (focus.kind === 'task' ? s.tasks[focus.taskId] : undefined));
  const session = useDataStore((s) => {
    if (focus.kind === 'session') return s.sessions[focus.sessionId];
    if (focus.kind === 'task' && task) return s.sessions[task.sessionId];
    return undefined;
  });
  const project = useDataStore((s) => (session ? s.projects[session.projectId] : undefined));

  const crumbs: Array<{ label: string; onClick: () => void; title?: string }> = [
    { label: 'Universe', onClick: () => focusActions.focusUniverse(), title: 'Back to the overall universe view (U)' },
  ];
  if (project) crumbs.push({ label: project.name, onClick: () => (session ? focusActions.focusSession(session.id) : focusActions.focusUniverse()) });
  if (session)
    crumbs.push({
      label: session.name,
      onClick: () => {
        focusActions.focusSession(session.id);
        uiActions.openInspector({ kind: 'session', id: session.id });
      },
    });
  if (task)
    crumbs.push({
      label: task.title,
      onClick: () => {
        focusActions.focusTask(task.id);
        uiActions.openInspector({ kind: 'task', id: task.id });
      },
    });

  return (
    <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex items-start gap-3">
      <nav aria-label="Breadcrumb" className="pointer-events-auto glass rounded-xl h-10 flex items-center gap-1 px-2 min-w-0 max-w-[min(100%,720px)] anim-fade-up">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          const statusColor = last && task ? TASK_STATUS_META[task.status].color : null;
          return (
            <span key={`${crumb.label}-${i}`} className="flex items-center gap-1 min-w-0">
              {i > 0 && <ChevronRight size={14} className="text-faint shrink-0" aria-hidden="true" />}
              <button
                type="button"
                onClick={crumb.onClick}
                title={crumb.title}
                aria-current={last ? 'location' : undefined}
                className={[
                  'h-7 px-2 rounded-md text-[13px] truncate transition-colors',
                  last ? 'text-ink font-semibold bg-hover' : 'text-muted hover:text-ink hover:bg-hover',
                ].join(' ')}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  {statusColor && <Dot color={statusColor} />}
                  <span className="truncate">{crumb.label}</span>
                </span>
              </button>
            </span>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-2 anim-fade-up">
        <span
          className="glass rounded-xl h-10 flex items-center gap-2 px-3 text-[12px] font-medium"
          title={connection.detail}
          aria-live="polite"
        >
          <Dot
            color={
              connection.tone === 'ok'
                ? 'var(--status-completed)'
                : connection.tone === 'warn'
                  ? 'var(--status-working)'
                  : 'var(--status-failed)'
            }
            pulse={connection.phase === 'connecting' || connection.phase === 'reconnecting'}
          />
          {connection.mode === 'demo' ? 'Demo mode — mock data' : `Live — ${connection.label}`}
        </span>
        {focus.kind !== 'universe' && (
          <button
            type="button"
            onClick={() => focusActions.focusUniverse()}
            className="glass rounded-xl h-10 flex items-center gap-2 px-3 text-[12.5px] font-medium text-ink hover:bg-active transition-colors"
            title="Return to the overall universe view (U)"
          >
            <Maximize2 size={15} strokeWidth={1.9} aria-hidden="true" />
            Universe view
          </button>
        )}
      </div>
    </div>
  );
}
