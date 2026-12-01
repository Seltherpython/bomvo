import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { SettingsPanel } from '../SettingsPanel';
import { ShortcutsDialog } from '../ShortcutsDialog';
import { SessionsPanel } from '../SessionsPanel';
import { ProjectsPanel } from '../ProjectsPanel';
import { ActivityPanel } from '../ActivityPanel';
import { settingsActions, useSettingsStore } from '@/stores/useSettingsStore';
import { dataActions, useDataStore } from '@/stores/useDataStore';
import { useUiStore } from '@/stores/useUiStore';
import { useFocusStore } from '@/stores/useFocusStore';
import { useApplyTheme } from '@/hooks/useTheme';
import { renderHook } from '@testing-library/react';
import type { ActivityEvent, Session, Task } from '@/types/domain';

const NOW = Date.now();

function seed() {
  useDataStore.getState().reset('demo');
  const sessions: Session[] = [
    { id: 'ses-1', projectId: 'prj-b', name: 'Zeta session', agentName: 'Claude Code', status: 'active', startedAt: NOW - 1000, lastEventAt: NOW - 500, inventory: { files: 40, directories: 4 } },
    { id: 'ses-2', projectId: 'prj-a', name: 'Alpha session', agentName: 'Codex', status: 'completed', startedAt: NOW - 9000, endedAt: NOW - 4000, lastEventAt: NOW - 4000, summary: 'Done' },
    { id: 'ses-3', projectId: 'prj-b', name: 'Lost session', agentName: 'Claude Code', status: 'disconnected', startedAt: NOW - 20_000, lastEventAt: NOW - 10_000 },
  ];
  const tasks: Task[] = [
    { id: 'tsk-1', sessionId: 'ses-1', projectId: 'prj-b', title: 'Working task', status: 'working', size: 'small', errors: [], startedAt: NOW - 900 },
    { id: 'tsk-2', sessionId: 'ses-1', projectId: 'prj-b', title: 'Failed task', status: 'failed', size: 'large', errors: [{ id: 'e', at: NOW - 700, message: 'boom' }], startedAt: NOW - 900, completedAt: NOW - 600 },
    { id: 'tsk-3', sessionId: 'ses-2', projectId: 'prj-a', title: 'Done task', status: 'completed', size: 'small', errors: [], startedAt: NOW - 8000, completedAt: NOW - 5000 },
  ];
  const events: ActivityEvent[] = [
    { id: 'e1', seq: 1, at: NOW - 9000, type: 'session_started', sessionId: 'ses-2', projectId: 'prj-a', message: 'Session started — Codex' },
    { id: 'e2', seq: 2, at: NOW - 8000, type: 'task_started', sessionId: 'ses-2', projectId: 'prj-a', taskId: 'tsk-3', message: 'Started task: Done task' },
    { id: 'e3', seq: 3, at: NOW - 5000, type: 'task_completed', sessionId: 'ses-2', projectId: 'prj-a', taskId: 'tsk-3', message: 'Completed task: Done task' },
    { id: 'e4', seq: 4, at: NOW - 700, type: 'error', sessionId: 'ses-1', projectId: 'prj-b', taskId: 'tsk-2', message: 'boom' },
    { id: 'e5', seq: 5, at: NOW - 600, type: 'file_created', sessionId: 'ses-1', projectId: 'prj-b', taskId: 'tsk-1', message: 'Created x.ts (+3)', meta: { path: 'x.ts', insertions: 3 } },
    { id: 'e6', seq: 6, at: NOW - 500, type: 'file_deleted', sessionId: 'ses-1', projectId: 'prj-b', taskId: 'tsk-1', message: 'Deleted y.ts', meta: { path: 'y.ts' } },
  ];
  dataActions.applySnapshot({
    mode: 'demo',
    generatedAt: NOW,
    lastSeq: 6,
    projects: [
      { id: 'prj-a', name: 'Alpha', color: '#ff0000', repository: 'github.com/x/alpha', language: 'Go', description: 'Alpha service' },
      { id: 'prj-b', name: 'Beta', color: '#00ff00' },
    ],
    sessions,
    tasks,
    fileChanges: [{ id: 'f1', sessionId: 'ses-1', projectId: 'prj-b', taskId: 'tsk-1', path: 'x.ts', kind: 'created', at: NOW - 500, insertions: 3 }],
    toolActivity: [],
    events,
  });
  dataActions.setConnection({ ...useDataStore.getState().connection, phase: 'connected', message: 'Demo mode — simulated data, no backend connected' });
}

beforeEach(() => {
  localStorage.clear();
  useSettingsStore.getState().resetSettings();
  settingsActions.setBackend({ mode: 'demo', snapshotUrl: '', eventsUrl: '', replayUrl: '', authToken: '' });
  useUiStore.setState({ view: 'universe', inspector: null, shortcutsOpen: false });
  useFocusStore.setState({ focus: { kind: 'universe' }, focusNonce: 0 });
  seed();
});

describe('SettingsPanel', () => {
  it('changes theme, camera, visualisation and backend settings with real effect', () => {
    render(<SettingsPanel />);
    const form = screen.getByRole('form', { name: 'Settings' });

    // Theme
    const themeGroup = within(form).getByRole('group', { name: 'Theme' });
    fireEvent.click(within(themeGroup).getByRole('button', { name: 'Light' }));
    expect(useSettingsStore.getState().theme).toBe('light');
    fireEvent.click(within(themeGroup).getByRole('button', { name: 'System' }));
    expect(useSettingsStore.getState().theme).toBe('system');

    // Camera switches
    const smooth = screen.getByRole('switch', { name: /Smooth transitions/ });
    fireEvent.click(smooth);
    expect(useSettingsStore.getState().camera.smoothTransitions).toBe(false);
    expect(smooth.getAttribute('aria-checked')).toBe('false');
    const rotate = screen.getByRole('slider', { name: 'Drag sensitivity' });
    fireEvent.change(rotate, { target: { value: '1.2' } });
    expect(useSettingsStore.getState().camera.rotateSpeed).toBe(1.2);
    fireEvent.click(within(screen.getByRole('group', { name: 'Reduce motion' })).getByRole('button', { name: 'On' }));
    expect(useSettingsStore.getState().camera.reduceMotion).toBe('on');

    // Visualisation
    fireEvent.click(within(screen.getByRole('group', { name: 'Quality' })).getByRole('button', { name: 'Low' }));
    expect(useSettingsStore.getState().visualization.quality).toBe('low');
    fireEvent.click(screen.getByRole('switch', { name: /Shadows/ }));
    expect(useSettingsStore.getState().visualization.shadows).toBe(false);
    fireEvent.click(screen.getByRole('switch', { name: /Ambient motion/ }));
    expect(useSettingsStore.getState().visualization.ambientMotion).toBe(false);
    fireEvent.click(within(screen.getByRole('group', { name: 'Vegetation density' })).getByRole('button', { name: 'Lush' }));
    expect(useSettingsStore.getState().visualization.vegetation).toBe('lush');

    // Settings persist to localStorage under the versioned key
    const raw = JSON.parse(localStorage.getItem('bomvo.dashboard.settings.v1') ?? '{}');
    expect(raw.version).toBe(1);
    expect(raw.state.visualization.quality).toBe('low');
  });

  it('applies backend configuration explicitly, validates live mode and shows connection state', () => {
    render(<SettingsPanel />);
    expect(screen.getByText(/Demo · Simulated events/)).toBeTruthy();
    expect(screen.getByText(/Demo mode shows a hand-written universe/)).toBeTruthy();

    // Switch to live: URLs are required before the button enables.
    fireEvent.click(within(screen.getByRole('group', { name: 'Data source' })).getByRole('button', { name: 'Live' }));
    const apply = screen.getByRole('button', { name: /Apply & connect/ });
    expect(apply.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Both the snapshot URL and the events URL are required/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Snapshot URL'), { target: { value: 'https://api.example.com/state' } });
    fireEvent.change(screen.getByLabelText('Events WebSocket URL'), { target: { value: 'wss://api.example.com/ws' } });
    expect(screen.getByRole('button', { name: /Apply & connect/ }).hasAttribute('disabled')).toBe(false);
    expect(useSettingsStore.getState().backend.mode).toBe('demo'); // not applied yet
    fireEvent.click(screen.getByRole('button', { name: /Apply & connect/ }));
    const be = useSettingsStore.getState().backend;
    expect(be.mode).toBe('live');
    expect(be.snapshotUrl).toBe('https://api.example.com/state');
    expect(be.eventsUrl).toBe('wss://api.example.com/ws');
    expect(be.reconnectNonce).toBe(1);
    expect(screen.getByRole('button', { name: /Connected configuration/ }).hasAttribute('disabled')).toBe(true);
  });

  it('lists the shortcuts and resets preferences without touching the backend mode', () => {
    settingsActions.setBackend({ mode: 'live', snapshotUrl: 'https://a.test/s', eventsUrl: 'wss://a.test/e' });
    render(<SettingsPanel />);
    expect(screen.getByRole('heading', { level: 3, name: 'Keyboard shortcuts' })).toBeTruthy();
    expect(screen.getByRole('list')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reset preferences/ }));
    const s = useSettingsStore.getState();
    expect(s.theme).toBe('dark');
    expect(s.backend.mode).toBe('live');
    expect(s.backend.snapshotUrl).toBe('');
  });

  it('shows a live error with an explicit escape hatch to demo', () => {
    settingsActions.setBackend({ mode: 'live', snapshotUrl: 'https://a.test/s', eventsUrl: 'wss://a.test/e' });
    dataActions.setConnection({
      ...useDataStore.getState().connection,
      mode: 'live',
      phase: 'error',
      error: 'Snapshot request failed (HTTP 503)',
      message: 'Live backend unavailable',
      gap: { from: 10, to: 12, replayed: false },
    });
    render(<SettingsPanel />);
    expect(screen.getByText(/Snapshot request failed \(HTTP 503\)/)).toBeTruthy();
    expect(screen.getByText(/Missed events 10–12 could not be replayed/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Switch to demo data/ }));
    expect(useSettingsStore.getState().backend.mode).toBe('demo');
  });
});

describe('ShortcutsDialog', () => {
  it('groups the shortcuts and closes', () => {
    useUiStore.getState().setShortcutsOpen(true);
    render(<ShortcutsDialog />);
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(dialog).getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(within(dialog).getByText('Re-focus selection')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close panel' }));
    expect(useUiStore.getState().shortcutsOpen).toBe(false);
  });
});

describe('SessionsPanel', () => {
  it('groups sessions by project with agent, status and counts; click focuses the planet', () => {
    render(<SessionsPanel />);
    const dialog = screen.getByRole('dialog', { name: 'Sessions' });
    expect(within(dialog).getByText('demo data')).toBeTruthy();
    expect(dialog.textContent).toMatch(/3 sessions · 3 tasks/);
    const sections = within(dialog).getAllByRole('region');
    expect(sections.map((s) => s.getAttribute('aria-labelledby'))).toEqual(['sp-prj-a', 'sp-prj-b']);
    const beta = sections[1]!;
    const rows = within(beta).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(beta).getByText('Zeta session')).toBeTruthy();
    expect(rows[0]!.textContent).toMatch(/Claude Code/);
    expect(rows[0]!.textContent).toMatch(/Active/);
    expect(rows[1]!.textContent).toMatch(/Disconnected/);
    expect(within(beta).getByTitle('Agent disconnected')).toBeTruthy();
    fireEvent.click(within(beta).getByRole('button', { name: /Zeta session/ }));
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-1' });
    expect(useUiStore.getState().inspector).toEqual({ kind: 'session', id: 'ses-1' });
    expect(useUiStore.getState().view).toBe('universe');
  });

  it('shows an empty state when there is nothing to list', () => {
    useDataStore.getState().reset('demo');
    render(<SessionsPanel />);
    expect(screen.getByText('No sessions yet')).toBeTruthy();
  });
});

describe('ProjectsPanel', () => {
  it('summarises each project and lists its sessions', () => {
    render(<ProjectsPanel />);
    const dialog = screen.getByRole('dialog', { name: 'Projects' });
    const articles = within(dialog).getAllByRole('article');
    expect(articles).toHaveLength(2);
    expect(within(articles[0]!).getByText('Alpha')).toBeTruthy();
    expect(within(articles[0]!).getByText('Alpha service')).toBeTruthy();
    expect(within(articles[0]!).getByText('github.com/x/alpha')).toBeTruthy();
    // Beta: 1 working, 1 failed → counts and file tallies (+1 created)
    expect(within(articles[1]!).getByText('Beta')).toBeTruthy();
    expect(within(articles[1]!).getByText('+1')).toBeTruthy();
    fireEvent.click(within(articles[1]!).getAllByRole('button', { name: /Focus island of Zeta session/ })[0]!);
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-1' });
  });
});

describe('ActivityPanel', () => {
  it('lists events newest first, filters them and navigates to the task', () => {
    render(<ActivityPanel />);
    const dialog = screen.getByRole('dialog', { name: 'Activity' });
    const items = within(dialog).getAllByRole('listitem');
    expect(items).toHaveLength(6);
    expect(within(items[0]!).getByText('Deleted y.ts')).toBeTruthy();
    expect(within(items[0]!).getByText('#6')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Errors' }));
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);
    expect(within(dialog).getByText('boom')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sessions' }));
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Files' }));
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(within(dialog).getByRole('button', { name: 'All' }));
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Session' }), { target: { value: 'ses-2' } });
    const alpha = within(dialog).getAllByRole('listitem');
    expect(alpha).toHaveLength(3);
    fireEvent.click(within(alpha[0]!).getByRole('button'));
    expect(useFocusStore.getState().focus).toEqual({ kind: 'task', taskId: 'tsk-3' });
    expect(useUiStore.getState().inspector).toEqual({ kind: 'task', id: 'tsk-3' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Errors' }));
    expect(screen.getByText('No events match')).toBeTruthy();

    // Chronological order toggle.
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Session' }), { target: { value: 'all' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'All' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show oldest first' }));
    expect(within(dialog).getAllByRole('listitem')[0]!.textContent).toContain('Session started — Codex');
    expect(dialog.textContent).toContain('oldest first');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show newest first' }));
    expect(within(dialog).getAllByRole('listitem')[0]!.textContent).toContain('Deleted y.ts');
  });
});

describe('useApplyTheme', () => {
  it('writes data-theme and reduce-motion attributes', () => {
    const matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    vi.stubGlobal('matchMedia', matchMedia);
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#0f1420';
    document.head.appendChild(meta);
    try {
      const { unmount } = renderHook(() => useApplyTheme());
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(document.documentElement.dataset.reducedMotion).toBe('true');
      act(() => {
        settingsActions.setTheme('light');
      });
      expect(document.documentElement.dataset.theme).toBe('light');
      act(() => {
        settingsActions.setCamera({ reduceMotion: 'off' });
      });
      expect(document.documentElement.dataset.reducedMotion).toBe('false');
      act(() => {
        settingsActions.setTheme('system');
      });
      expect(['dark', 'light']).toContain(document.documentElement.dataset.theme);
      const expectedMeta = document.documentElement.dataset.theme === 'dark' ? '#0f1420' : '#eef3f8';
      expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(expectedMeta);
      expect(document.title).toBe('Bomvo — Universe');
      unmount();
      meta.remove();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
