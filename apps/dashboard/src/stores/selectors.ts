import { useMemo } from 'react';
import type { ActivityEvent, FileChange, Project, Session, Task, ToolActivity } from '@/types/domain';
import { useDataStore } from './useDataStore';

/**
 * Derived lists. Each hook selects the underlying record (a stable reference
 * until that record changes) and memoises the sorted/filtered view on top.
 */

export function useSessionList(): Session[] {
  const sessions = useDataStore((s) => s.sessions);
  return useMemo(
    () => Object.values(sessions).sort((a, b) => (b.lastEventAt ?? b.startedAt) - (a.lastEventAt ?? a.startedAt)),
    [sessions],
  );
}

export function useProjectList(): Project[] {
  const projects = useDataStore((s) => s.projects);
  return useMemo(() => Object.values(projects).sort((a, b) => a.name.localeCompare(b.name)), [projects]);
}

export function useTaskList(): Task[] {
  const tasks = useDataStore((s) => s.tasks);
  return useMemo(() => Object.values(tasks), [tasks]);
}

export function useTasksForSession(sessionId: string | null | undefined): Task[] {
  const tasks = useDataStore((s) => s.tasks);
  return useMemo(() => {
    if (!sessionId) return [];
    return Object.values(tasks).filter((t) => t.sessionId === sessionId);
  }, [tasks, sessionId]);
}

export function useEvents(limit = 200): ActivityEvent[] {
  const events = useDataStore((s) => s.events);
  return useMemo(() => events.slice(0, limit), [events, limit]);
}

export function useEventsForTask(taskId: string): ActivityEvent[] {
  const events = useDataStore((s) => s.events);
  return useMemo(() => {
    const out = events.filter((e) => e.taskId === taskId);
    // Newest first → chronological for the timeline.
    return out.reverse();
  }, [events, taskId]);
}

export function useEventsForSession(sessionId: string): ActivityEvent[] {
  const events = useDataStore((s) => s.events);
  return useMemo(() => events.filter((e) => e.sessionId === sessionId), [events, sessionId]);
}

export function useFileChangesForTask(taskId: string): FileChange[] {
  const changes = useDataStore((s) => s.fileChanges);
  return useMemo(
    () =>
      Object.values(changes)
        .filter((c) => c.taskId === taskId)
        .sort((a, b) => a.at - b.at),
    [changes, taskId],
  );
}

export function useToolActivityForTask(taskId: string): ToolActivity[] {
  const tools = useDataStore((s) => s.toolActivity);
  return useMemo(
    () =>
      Object.values(tools)
        .filter((t) => t.taskId === taskId)
        .sort((a, b) => a.at - b.at),
    [tools, taskId],
  );
}

export function useTask(taskId: string | null | undefined): Task | undefined {
  return useDataStore((s) => (taskId ? s.tasks[taskId] : undefined));
}

export function useSession(sessionId: string | null | undefined): Session | undefined {
  return useDataStore((s) => (sessionId ? s.sessions[sessionId] : undefined));
}

export function useProject(projectId: string | null | undefined): Project | undefined {
  return useDataStore((s) => (projectId ? s.projects[projectId] : undefined));
}

export interface SessionStats {
  total: number;
  active: number;
  completed: number;
  disconnected: number;
  idle: number;
}

export function useSessionStats(): SessionStats {
  const sessions = useDataStore((s) => s.sessions);
  return useMemo(() => {
    const stats: SessionStats = { total: 0, active: 0, completed: 0, disconnected: 0, idle: 0 };
    for (const s of Object.values(sessions)) {
      stats.total += 1;
      stats[s.status] += 1;
    }
    return stats;
  }, [sessions]);
}

export function useTaskStats(): { total: number; byStatus: Record<Task['status'], number> } {
  const tasks = useDataStore((s) => s.tasks);
  return useMemo(() => {
    const byStatus: Record<Task['status'], number> = { planned: 0, working: 0, completed: 0, failed: 0 };
    let total = 0;
    for (const t of Object.values(tasks)) {
      total += 1;
      byStatus[t.status] += 1;
    }
    return { total, byStatus };
  }, [tasks]);
}

/** Overall "agent" connectivity as far as the data shows it. */
export function useAgentConnection(): { label: string; tone: 'ok' | 'warn' | 'off' | 'unknown' } {
  const sessions = useDataStore((s) => s.sessions);
  return useMemo(() => {
    const list = Object.values(sessions);
    const active = list.filter((s) => s.status === 'active').length;
    const disconnected = list.filter((s) => s.status === 'disconnected').length;
    if (list.length === 0) return { label: 'No sessions', tone: 'unknown' };
    if (active > 0) return { label: `${active} active agent${active === 1 ? '' : 's'}`, tone: disconnected ? 'warn' : 'ok' };
    if (disconnected > 0) return { label: `${disconnected} disconnected`, tone: 'off' };
    return { label: 'No active agents', tone: 'unknown' };
  }, [sessions]);
}
