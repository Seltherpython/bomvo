import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  CircleDot,
  FilePen,
  FilePlus,
  FileX,
  Flag,
  Hammer,
  ListChecks,
  PlayCircle,
  Plug,
  PlugZap,
  Unplug,
  XCircle,
} from 'lucide-react';
import type { ActivityEvent, ActivityType } from '@/types/domain';
import { useProject, useSession } from '@/stores/selectors';
import { formatRelative } from '@/lib/time';

export const EVENT_ICON: Record<ActivityType, LucideIcon> = {
  session_started: PlayCircle,
  session_ended: Flag,
  session_disconnected: Unplug,
  session_reconnected: PlugZap,
  task_planned: ListChecks,
  task_started: Hammer,
  progress: Activity,
  file_created: FilePlus,
  file_modified: FilePen,
  file_deleted: FileX,
  tool_activity: CircleDot,
  error: AlertTriangle,
  task_completed: CheckCircle2,
  task_failed: XCircle,
};

export const EVENT_COLOR: Record<ActivityType, string> = {
  session_started: 'var(--info)',
  session_ended: 'var(--ink-faint)',
  session_disconnected: 'var(--status-failed)',
  session_reconnected: 'var(--status-completed)',
  task_planned: 'var(--status-planned)',
  task_started: 'var(--status-working)',
  progress: 'var(--status-working)',
  file_created: 'var(--status-completed)',
  file_modified: 'var(--info)',
  file_deleted: 'var(--status-failed)',
  tool_activity: 'var(--ink-muted)',
  error: 'var(--status-failed)',
  task_completed: 'var(--status-completed)',
  task_failed: 'var(--status-failed)',
};

export function EventIcon({ type, size = 14, className }: { type: ActivityType; size?: number; className?: string }) {
  const Icon = EVENT_ICON[type];
  return <Icon size={size} strokeWidth={2} className={className} style={{ color: EVENT_COLOR[type] }} aria-hidden="true" />;
}

interface EventRowProps {
  event: ActivityEvent;
  now: number;
  showContext?: boolean;
  onClick?: () => void;
  as?: 'button' | 'div';
}

/** One activity event. Rendered as a button when it can navigate somewhere. */
export function EventRow({ event, now, showContext = true, onClick, as = 'button' }: EventRowProps) {
  const session = useSession(event.sessionId);
  const project = useProject(event.projectId ?? session?.projectId);
  const context = showContext ? (
    <span className="text-[11px] text-faint truncate">
      {project ? `${project.name} · ` : ''}
      {session?.name ?? 'Unknown session'}
    </span>
  ) : null;

  const body = (
    <>
      <span className="flex items-start gap-2.5 min-w-0">
        <span className="mt-[3px] shrink-0">
          <EventIcon type={event.type} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] text-ink leading-snug break-words">{event.message}</span>
          {context}
        </span>
      </span>
      <span className="flex flex-col items-end gap-0.5 shrink-0 pl-2">
        <time className="text-[11px] text-faint tabular whitespace-nowrap" dateTime={new Date(event.at).toISOString()} title={new Date(event.at).toLocaleString()}>
          {formatRelative(event.at, now)}
        </time>
        {event.seq !== undefined && <span className="text-[10px] text-faint/70 tabular">#{event.seq}</span>}
      </span>
    </>
  );

  if (as === 'button') {
    return (
      <button type="button" className="feed-item text-left" onClick={onClick} disabled={!onClick}>
        {body}
      </button>
    );
  }
  return <div className="feed-item">{body}</div>;
}

export { Bot as AgentIcon, Plug as PlugIcon };
