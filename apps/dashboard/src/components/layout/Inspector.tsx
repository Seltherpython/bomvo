import { X } from 'lucide-react';
import { useInspector } from '@/stores/useUiStore';
import { uiActions } from '@/stores/useUiStore';
import { TaskInspector, SessionInspector } from '@/panels/Inspectors';
import { useTask, useSession } from '@/stores/selectors';

/**
 * Right-hand inspector for the current selection (a building or a planet).
 * Closing it never moves the camera.
 */
export function Inspector() {
  const inspector = useInspector();
  const task = useTask(inspector?.kind === 'task' ? inspector.id : null);
  const session = useSession(inspector?.kind === 'session' ? inspector.id : null);

  if (!inspector) return null;

  return (
    <aside
      aria-label={inspector.kind === 'task' ? 'Building inspector' : 'Session inspector'}
      className={[
        'panel pointer-events-auto absolute z-20 flex flex-col overflow-hidden anim-slide-right',
        // Bottom sheet on narrow screens, right panel on wide ones.
        'left-3 right-3 bottom-3 top-auto h-[min(62vh,640px)]',
        'md:left-auto md:right-3 md:top-3 md:bottom-3 md:h-auto md:w-[min(100vw-24px,400px)]',
      ].join(' ')}
    >
      <button
        type="button"
        className="icon-btn absolute top-3 right-3 z-10"
        onClick={() => uiActions.closeInspector()}
        aria-label="Close inspector"
        title="Close (Esc)"
      >
        <X size={17} strokeWidth={2} aria-hidden="true" />
      </button>
      {inspector.kind === 'task' ? (
        task ? (
          <TaskInspector task={task} />
        ) : (
          <MissingEntity kind="task" />
        )
      ) : session ? (
        <SessionInspector sessionId={session.id} />
      ) : (
        <MissingEntity kind="session" />
      )}
    </aside>
  );
}

function MissingEntity({ kind }: { kind: 'task' | 'session' }) {
  return (
    <div className="p-6 flex flex-col items-start gap-3">
      <p className="text-[13px] text-muted">
        This {kind === 'task' ? 'building' : 'island'} is no longer reported by the data provider.
      </p>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => uiActions.closeInspector()}>
        Close
      </button>
    </div>
  );
}
