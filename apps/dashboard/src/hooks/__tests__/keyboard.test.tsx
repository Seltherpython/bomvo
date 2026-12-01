import { beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useKeyboardShortcuts } from '../useKeyboardShortcuts';
import { SHORTCUTS } from '../useKeyboardShortcuts';
import { useUiStore, uiActions } from '@/stores/useUiStore';
import { useFocusStore, focusActions } from '@/stores/useFocusStore';
import { settingsActions, useSettingsStore } from '@/stores/useSettingsStore';
import { dataActions, useDataStore } from '@/stores/useDataStore';
import { useNow, RelativeTime } from '../useNow';
import { formatRelative } from '@/lib/time';

const NOW = 1_760_000_000_000;

function Harness() {
  useKeyboardShortcuts();
  return (
    <div>
      <input aria-label="Text field" />
      <textarea aria-label="Textarea" />
      <select aria-label="Select">
        <option value="a">a</option>
      </select>
    </div>
  );
}

const key = (value: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document.body, { key: value, ...init });

beforeEach(() => {
  useUiStore.setState({ view: 'universe', inspector: null, shortcutsOpen: false, legendOpen: true, announcement: null, announcementNonce: 0 });
  useFocusStore.setState({ focus: { kind: 'universe' }, focusNonce: 0, transitioning: false });
  settingsActions.setTheme('dark');
  useDataStore.getState().reset('demo');
  dataActions.applySnapshot({
    mode: 'demo',
    generatedAt: NOW,
    lastSeq: 1,
    projects: [{ id: 'prj-1', name: 'Project', color: '#ffb454' }],
    sessions: [
      { id: 'ses-a', projectId: 'prj-1', name: 'A', agentName: 'Agent', status: 'active', startedAt: NOW - 1000 },
      { id: 'ses-b', projectId: 'prj-1', name: 'B', agentName: 'Agent', status: 'active', startedAt: NOW - 5000 },
      { id: 'ses-c', projectId: 'prj-1', name: 'C', agentName: 'Agent', status: 'active', startedAt: NOW - 9000 },
    ],
    tasks: [{ id: 'tsk-c', sessionId: 'ses-c', projectId: 'prj-1', title: 'C', status: 'working', size: 'small', errors: [] }],
    fileChanges: [],
    toolActivity: [],
    events: [],
  });
});

describe('keyboard shortcuts', () => {
  it('has unique keys and complete metadata', () => {
    const seen = new Set<string>();
    for (const s of SHORTCUTS) {
      expect(s.label.length).toBeGreaterThan(2);
      expect(['Navigation', 'Camera', 'Interface']).toContain(s.group);
      expect(s.keys.length).toBeGreaterThan(0);
      for (const k of s.keys) {
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }
    }
  });

  it('switches views, toggles interface bits and never scrolls the page', () => {
    render(<Harness />);
    key('s');
    expect(useUiStore.getState().view).toBe('sessions');
    key('p');
    expect(useUiStore.getState().view).toBe('projects');
    key('a');
    expect(useUiStore.getState().view).toBe('activity');
    key(',');
    expect(useUiStore.getState().view).toBe('settings');
    key(',');
    expect(useUiStore.getState().view).toBe('universe');
    key('S');
    expect(useUiStore.getState().view).toBe('sessions');

    key('l');
    expect(useUiStore.getState().legendOpen).toBe(false);
    key('t');
    expect(useSettingsStore.getState().theme).toBe('light');
    key('T');
    expect(useSettingsStore.getState().theme).toBe('dark');

    key('?');
    expect(useUiStore.getState().shortcutsOpen).toBe(true);
    key('Escape');
    expect(useUiStore.getState().shortcutsOpen).toBe(false);
    expect(useUiStore.getState().view).toBe('sessions');
  });

  it('focuses the universe and re-focuses the current target', () => {
    render(<Harness />);
    focusActions.focusSession('ses-a');
    const n = useFocusStore.getState().focusNonce;
    key('f');
    expect(useFocusStore.getState().focusNonce).toBe(n + 1);
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-a' });
    key('u');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'universe' });
    expect(useUiStore.getState().view).toBe('universe');
  });

  it('cycles sessions in recency order from the current selection', () => {
    render(<Harness />);
    key(']');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-a' });
    expect(useUiStore.getState().inspector).toEqual({ kind: 'session', id: 'ses-a' });
    expect(useUiStore.getState().announcement).toBe('Focused session A');
    key(']');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-b' });
    key(']');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-c' });
    key(']');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-a' });
    key('[');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-c' });
    // From a task, cycling continues from the task's session.
    focusActions.focusTask('tsk-c');
    key(']');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-a' });
  });

  it('closes layers in order with Escape', () => {
    render(<Harness />);
    act(() => {
      uiActions.setView('activity');
      uiActions.setShortcutsOpen(true);
      uiActions.openInspector({ kind: 'session', id: 'ses-a' });
      focusActions.focusSession('ses-a');
    });
    key('Escape');
    expect(useUiStore.getState().shortcutsOpen).toBe(false);
    expect(useUiStore.getState().view).toBe('activity');
    key('Escape');
    expect(useUiStore.getState().view).toBe('universe');
    expect(useUiStore.getState().inspector).toEqual({ kind: 'session', id: 'ses-a' });
    key('Escape');
    expect(useUiStore.getState().inspector).toBeNull();
    expect(useFocusStore.getState().focus.kind).toBe('session');
    key('Escape');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'universe' });
  });

  it('ignores typing targets and modifier chords', () => {
    render(<Harness />);
    const before = { view: useUiStore.getState().view, legend: useUiStore.getState().legendOpen, theme: useSettingsStore.getState().theme };
    fireEvent.keyDown(screen.getByLabelText('Text field'), { key: 's' });
    fireEvent.keyDown(screen.getByLabelText('Textarea'), { key: 'l' });
    fireEvent.keyDown(screen.getByLabelText('Select'), { key: 't' });
    key('s', { ctrlKey: true });
    key('p', { metaKey: true });
    key('a', { altKey: true });
    expect(useUiStore.getState().view).toBe(before.view);
    expect(useUiStore.getState().legendOpen).toBe(before.legend);
    expect(useSettingsStore.getState().theme).toBe(before.theme);
    // The browser's own shortcuts (e.g. Cmd+L) are not hijacked.
    const event = new KeyboardEvent('keydown', { key: 'l', metaKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('removes the listener on unmount', () => {
    const { unmount } = render(<Harness />);
    unmount();
    key('s');
    expect(useUiStore.getState().view).toBe('universe');
  });
});

describe('useNow', () => {
  it('formats relative times and never shows a future "ago"', () => {
    const { result } = renderHook(() => useNow(60_000));
    expect(typeof result.current).toBe('number');
    expect(formatRelative(NOW - 150_000, NOW)).toMatch(/2\s+minutes? ago/);
    expect(formatRelative(NOW - 5 * 60_000, NOW)).toMatch(/5\s+minutes? ago/);
    expect(formatRelative(NOW - 3 * 3_600_000, NOW)).toMatch(/3\s+hours? ago/);
    expect(formatRelative(NOW - 2 * 86_400_000, NOW)).toMatch(/2\s+days? ago/);
    expect(formatRelative(NOW + 3_600_000, NOW)).toMatch(/in 1 hour/);
    const { getByText } = render(<RelativeTime at={NOW + 10_000} now={NOW} />);
    expect(getByText(/in a moment/)).toBeTruthy();
  });
});
