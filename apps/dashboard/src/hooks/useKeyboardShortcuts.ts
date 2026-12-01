import { useEffect } from 'react';
import { useDataStore } from '@/stores/useDataStore';
import { focusActions, useFocusStore } from '@/stores/useFocusStore';
import { uiActions, useUiStore } from '@/stores/useUiStore';
import { settingsActions, useSettingsStore } from '@/stores/useSettingsStore';

export interface Shortcut {
  keys: string[];
  label: string;
  group: 'Navigation' | 'Camera' | 'Interface';
}

export const SHORTCUTS: Shortcut[] = [
  { keys: ['U'], label: 'Universe view', group: 'Camera' },
  { keys: ['F'], label: 'Re-focus selection', group: 'Camera' },
  { keys: ['[', ']'], label: 'Previous / next session island', group: 'Camera' },
  { keys: ['S'], label: 'Sessions', group: 'Navigation' },
  { keys: ['P'], label: 'Projects', group: 'Navigation' },
  { keys: ['A'], label: 'Activity', group: 'Navigation' },
  { keys: [','], label: 'Settings', group: 'Navigation' },
  { keys: ['L'], label: 'Toggle legend', group: 'Interface' },
  { keys: ['T'], label: 'Toggle theme', group: 'Interface' },
  { keys: ['?'], label: 'Keyboard shortcuts', group: 'Interface' },
  { keys: ['Esc'], label: 'Close panel / drawer, then back to universe', group: 'Interface' },
];

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function cycleSession(direction: 1 | -1): void {
  const { sessions } = useDataStore.getState();
  const list = Object.values(sessions).sort((a, b) => b.startedAt - a.startedAt);
  if (list.length === 0) return;
  const focus = useFocusStore.getState().focus;
  const current = focus.kind === 'session' || focus.kind === 'task' ? focus : null;
  let currentIndex = -1;
  if (current?.kind === 'session') currentIndex = list.findIndex((s) => s.id === current.sessionId);
  else if (current?.kind === 'task') {
    const task = useDataStore.getState().tasks[current.taskId];
    currentIndex = task ? list.findIndex((s) => s.id === task.sessionId) : -1;
  }
  const nextIndex = (currentIndex + direction + list.length) % list.length;
  const next = list[nextIndex];
  if (next) {
    focusActions.focusSession(next.id);
    uiActions.openInspector({ kind: 'session', id: next.id });
    uiActions.announce(`Focused session ${next.name}`);
  }
}

/** Global keyboard navigation. Everything here is also reachable by mouse. */
export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const ui = useUiStore.getState();
      const focus = useFocusStore.getState().focus;
      const key = e.key;

      if (key === 'Escape') {
        if (ui.shortcutsOpen) return uiActions.setShortcutsOpen(false);
        if (ui.view !== 'universe') return uiActions.setView('universe');
        if (ui.inspector) return uiActions.closeInspector();
        if (focus.kind !== 'universe') return focusActions.focusUniverse();
        return;
      }
      if (key === '?' || (key === '/' && e.shiftKey)) {
        e.preventDefault();
        return uiActions.setShortcutsOpen(!ui.shortcutsOpen);
      }
      switch (key.toLowerCase()) {
        case 'u':
          focusActions.focusUniverse();
          uiActions.setView('universe');
          break;
        case 'f':
          focusActions.reFocus();
          break;
        case '[':
          cycleSession(-1);
          break;
        case ']':
          cycleSession(1);
          break;
        case 's':
          uiActions.setView(ui.view === 'sessions' ? 'universe' : 'sessions');
          break;
        case 'p':
          uiActions.setView(ui.view === 'projects' ? 'universe' : 'projects');
          break;
        case 'a':
          uiActions.setView(ui.view === 'activity' ? 'universe' : 'activity');
          break;
        case ',':
          uiActions.setView(ui.view === 'settings' ? 'universe' : 'settings');
          break;
        case 'l':
          uiActions.toggleLegend();
          break;
        case 't': {
          const theme = useSettingsStore.getState().theme;
          settingsActions.setTheme(theme === 'dark' ? 'light' : 'dark');
          break;
        }
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
