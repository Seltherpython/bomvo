import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { TaskInspector, SessionInspector } from '@/panels/Inspectors';
import { StatusBar } from '@/components/layout/StatusBar';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { Hud } from '@/components/layout/Hud';
import { Inspector } from '@/components/layout/Inspector';
import { Overlay } from '@/components/layout/Overlay';
import { StateOverlays } from '@/components/layout/StateOverlays';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ViewsHost } from '@/components/layout/ViewsHost';
import { EventRow, EVENT_COLOR, EVENT_ICON } from '@/components/EventRow';
import { Button, Dot, IconButton, ProgressBar, Segmented, StatusBadge, Switch, SessionStatusBadge } from '@/components/ui/primitives';
import { dataActions, useDataStore } from '@/stores/useDataStore';
import { focusActions, useFocusStore } from '@/stores/useFocusStore';
import { uiActions, useUiStore } from '@/stores/useUiStore';
import { settingsActions, useSettingsStore } from '@/stores/useSettingsStore';
import type { ActivityEvent, ActivityType, Task } from '@/types/domain';

const NOW = 1_760_000_000_000;

const baseTask = (overrides: Partial<Task> = {}): Task => ({
  id: 'tsk-1',
  sessionId: 'ses-1',
  projectId: 'prj-1',
  title: 'Add a thing',
  status: 'working',
  size: 'small',
  errors: [],
  ...overrides,
});

function seed(task: Task, extra: { files?: boolean; tools?: boolean; events?: ActivityEvent[]; sessionStatus?: 'active' | 'disconnected' } = {}) {
  useDataStore.getState().reset('demo');
  dataActions.applySnapshot({
    mode: 'demo',
    generatedAt: NOW,
    lastSeq: extra.events?.at(-1)?.seq ?? null,
    projects: [{ id: 'prj-1', name: 'Bomvo', color: '#ffb454', language: 'TypeScript' }],
    sessions: [
      {
        id: 'ses-1',
        projectId: 'prj-1',
        name: 'Dashboard build',
        agentName: 'Claude Code',
        agentModel: 'claude-sonnet-4.5',
        status: extra.sessionStatus ?? 'active',
        startedAt: NOW - 3_600_000,
        lastEventAt: NOW - 1000,
        ...(extra.sessionStatus ? {} : { inventory: { files: 120, directories: 14 } }),
      },
    ],
    tasks: [task],
    fileChanges: extra.files
      ? [
          { id: 'fc-1', sessionId: 'ses-1', projectId: 'prj-1', taskId: 'tsk-1', path: 'src/a.ts', kind: 'created', at: NOW - 5000, insertions: 42 },
          { id: 'fc-2', sessionId: 'ses-1', projectId: 'prj-1', taskId: 'tsk-1', path: 'src/b.ts', kind: 'modified', at: NOW - 4000, insertions: 3, deletions: 9 },
          { id: 'fc-3', sessionId: 'ses-1', projectId: 'prj-1', taskId: 'tsk-1', path: 'src/c.ts', kind: 'deleted', at: NOW - 3000, deletions: 77 },
        ]
      : [],
    toolActivity: extra.tools
      ? [
          { id: 'ta-1', sessionId: 'ses-1', projectId: 'prj-1', taskId: 'tsk-1', at: NOW - 2500, kind: 'test', label: 'npx vitest run', detail: '38 passed', exitCode: 0 },
          { id: 'ta-2', sessionId: 'ses-1', projectId: 'prj-1', taskId: 'tsk-1', at: NOW - 2000, kind: 'command', label: 'git status', exitCode: 1 },
        ]
      : [],
    events: extra.events ?? [],
  });
}

beforeEach(() => {
  settingsActions.setBackend({ mode: 'demo', snapshotUrl: '', eventsUrl: '', replayUrl: '', authToken: '' });
  useUiStore.setState({ view: 'universe', inspector: null, shortcutsOpen: false, legendOpen: true, sidebarCollapsed: false });
  useFocusStore.setState({ focus: { kind: 'universe' }, focusNonce: 0, transitioning: false, zoomNonce: 0, zoomFactor: 1 });
});

describe('TaskInspector', () => {
  it('shows only what the provider reported and says so otherwise', () => {
    seed(baseTask({ description: undefined, summary: undefined, startedAt: undefined }));
    render(<TaskInspector task={baseTask({ description: undefined, summary: undefined, startedAt: undefined })} />);
    expect(screen.getByText('Add a thing')).toBeTruthy();
    expect(screen.getByText('House · small task')).toBeTruthy();
    expect(screen.getByText('Claude Code')).toBeTruthy();
    expect(screen.getByText(/claude-sonnet-4\.5/)).toBeTruthy();
    expect(screen.getByText('Bomvo')).toBeTruthy();
    expect(screen.getByText('Not started')).toBeTruthy();
    expect(screen.getByText('No errors reported for this task.')).toBeTruthy();
    expect(screen.getByText('No file changes reported for this task.')).toBeTruthy();
    expect(screen.getByText('No tool or command activity was reported for this task.')).toBeTruthy();
    expect(screen.getByText('No events recorded for this task yet.')).toBeTruthy();
    expect(screen.queryByText(/Task summary/)).toBeNull();
    // Nothing is invented: no description, no made-up commands.
    expect(screen.queryByText(/Ran |Edited |Searched /)).toBeNull();
  });

  it('lists reported files, commands, errors and a chronological timeline', () => {
    const events: ActivityEvent[] = [
      { id: 'e1', seq: 1, at: NOW - 9000, type: 'task_started', sessionId: 'ses-1', taskId: 'tsk-1', message: 'Started task: Add a thing' },
      { id: 'e2', seq: 2, at: NOW - 8000, type: 'file_created', sessionId: 'ses-1', taskId: 'tsk-1', message: 'Created src/a.ts (+42)', meta: { path: 'src/a.ts' } },
      { id: 'e3', seq: 3, at: NOW - 7000, type: 'error', sessionId: 'ses-1', taskId: 'tsk-1', message: 'Type error in a.ts', meta: { detail: 'line 12' } },
      { id: 'e4', seq: 4, at: NOW - 6000, type: 'task_failed', sessionId: 'ses-1', taskId: 'tsk-1', message: 'Failed task', meta: { summary: 'Gave up after three attempts.' } },
    ];
    const task = baseTask({ status: 'failed', size: 'large', summary: 'Gave up after three attempts.', errors: [{ id: 'x', at: NOW - 7000, message: 'Type error in a.ts', detail: 'line 12' }], startedAt: NOW - 9000, completedAt: NOW - 6000 });
    seed(task, { files: true, tools: true, events });
    render(<TaskInspector task={task} />);
    expect(screen.getByText('Office · large task')).toBeTruthy();
    expect(screen.getByText('src/a.ts')).toBeTruthy();
    expect(screen.getByText('src/b.ts')).toBeTruthy();
    expect(screen.getByText('src/c.ts')).toBeTruthy();
    expect(screen.getByText('+42')).toBeTruthy();
    expect(screen.getByText('−77')).toBeTruthy();
    expect(screen.getByText('npx vitest run')).toBeTruthy();
    expect(screen.getByText('38 passed')).toBeTruthy();
    expect(screen.getByText('exit 0')).toBeTruthy();
    expect(screen.getByText('exit 1')).toBeTruthy();
    // The error appears once in the error list and once in the timeline — nothing else is invented.
    expect(screen.getAllByText('Type error in a.ts').length).toBe(2);
    expect(screen.getByText('Gave up after three attempts.')).toBeTruthy();
    const items = within(document.getElementById('task-timeline')!).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Started task: Add a thing'),
      expect.stringContaining('Created src/a.ts (+42)'),
      expect.stringContaining('Type error in a.ts'),
      expect.stringContaining('Failed task'),
    ]);
    fireEvent.click(screen.getByRole('button', { name: /Focus building/ }));
    expect(useFocusStore.getState().focus).toEqual({ kind: 'task', taskId: 'tsk-1' });
  });

  it('opens the session inspector from the task', () => {
    seed(baseTask());
    render(<TaskInspector task={baseTask()} />);
    fireEvent.click(screen.getByRole('button', { name: /View session/ }));
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-1' });
    expect(useUiStore.getState().inspector).toEqual({ kind: 'session', id: 'ses-1' });
  });
});

describe('SessionInspector', () => {
  it('shows the island summary, inventory and buildings; flags disconnection', () => {
    seed(baseTask({ status: 'planned', startedAt: undefined }), { sessionStatus: 'disconnected' });
    render(<SessionInspector sessionId="ses-1" />);
    expect(screen.getByText('Dashboard build')).toBeTruthy();
    expect(screen.getByText(/Agent disconnected/)).toBeTruthy();
    expect(screen.getByText('Not reported')).toBeTruthy();
    const buildings = document.getElementById('session-buildings')!;
    expect(within(buildings).getByText('Add a thing')).toBeTruthy();
    expect(within(buildings).getByText(/Planned/)).toBeTruthy();
    fireEvent.click(within(buildings).getByRole('button', { name: /Add a thing/ }));
    expect(useFocusStore.getState().focus).toEqual({ kind: 'task', taskId: 'tsk-1' });
    expect(useUiStore.getState().inspector).toEqual({ kind: 'task', id: 'tsk-1' });
    fireEvent.click(screen.getByRole('button', { name: /Focus island/ }));
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-1' });
  });

  it('explains an island without buildings', () => {
    seed(baseTask());
    dataActions.applyUpdate({ type: 'entities', entities: { sessions: [{ id: 'ses-empty', projectId: 'prj-1', name: 'Empty', agentName: 'A', status: 'active', startedAt: NOW }] } });
    render(<SessionInspector sessionId="ses-empty" />);
    expect(screen.getByText(/No tasks reported for this session yet/)).toBeTruthy();
    render(<SessionInspector sessionId="missing" />);
    expect(screen.getByText(/no longer reported/)).toBeTruthy();
  });
});

describe('Inspector host', () => {
  it('closes without moving the camera and handles vanished entities', () => {
    seed(baseTask());
    uiActions.openInspector({ kind: 'task', id: 'tsk-1' });
    focusActions.focusTask('tsk-1');
    const before = useFocusStore.getState().focusNonce;
    render(<Inspector />);
    expect(screen.getByRole('complementary', { name: 'Building inspector' })).toBeTruthy();
    expect(document.querySelector('button[aria-label="Close inspector"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close inspector' }));
    expect(useUiStore.getState().inspector).toBeNull();
    expect(useFocusStore.getState().focusNonce).toBe(before);
    expect(useFocusStore.getState().focus).toEqual({ kind: 'task', taskId: 'tsk-1' });

    act(() => {
      uiActions.openInspector({ kind: 'task', id: 'gone' });
    });
    expect(screen.getByText(/no longer reported/)).toBeTruthy();
    act(() => {
      uiActions.openInspector({ kind: 'session', id: 'gone-too' });
    });
    expect(screen.getByRole('complementary', { name: 'Session inspector' })).toBeTruthy();
    expect(screen.getByText(/no longer reported/)).toBeTruthy();
  });
});

describe('StatusBar', () => {
  it('labels demo mode and never claims a connected agent in demo', () => {
    seed(baseTask());
    render(<StatusBar />);
    const bar = screen.getByRole('contentinfo');
    expect(within(bar).getByText('Demo (mock provider)')).toBeTruthy();
    expect(within(bar).getByText('1 active agent')).toBeTruthy();
    expect(within(bar).queryByText(/^Live$/)).toBeNull();
    expect(within(bar).getByText(/Shortcuts/)).toBeTruthy();
  });

  it('shows live mode, gaps and the last event', () => {
    seed(baseTask());
    dataActions.setConnection({
      ...useDataStore.getState().connection,
      mode: 'live',
      phase: 'connected',
      lastSeq: 42,
      lastEventAt: Date.now() - 5000,
      gap: { from: 40, to: 42, replayed: true },
    });
    render(<StatusBar />);
    expect(screen.getByText('Live')).toBeTruthy();
    expect(screen.getByText(/Gap 40–42/)).toBeTruthy();
    expect(screen.getByText(/replayed/)).toBeTruthy();
    expect(screen.getByText(/seq 42/)).toBeTruthy();
  });

  it('toggles the legend', () => {
    seed(baseTask());
    render(<StatusBar />);
    const toggle = screen.getByRole('button', { name: /Legend/ });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggle);
    expect(useUiStore.getState().legendOpen).toBe(false);
    expect(screen.queryByText('Planned')).toBeNull();
  });
});

describe('Sidebar', () => {
  it('navigates, shows the active count and opens settings from the backend pill', () => {
    seed(baseTask());
    render(<Sidebar />);
    const nav = screen.getByRole('navigation', { name: 'Primary' });
    const items = within(nav).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(within(nav).getByText('Bomvo')).toBeTruthy();
    fireEvent.click(within(nav).getByRole('button', { name: /Sessions/ }));
    expect(useUiStore.getState().view).toBe('sessions');
    expect(within(nav).getByRole('button', { name: /Sessions/ }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByLabelText('1 active')).toBeTruthy();
    fireEvent.click(within(nav).getByTitle('Backend connection — opens Settings'));
    expect(useUiStore.getState().view).toBe('settings');
    expect(within(nav).getByText('Demo data')).toBeTruthy();
    fireEvent.click(within(nav).getByRole('button', { name: /Collapse sidebar/ }));
    expect(useUiStore.getState().sidebarCollapsed).toBe(true);
    expect(within(nav).getByRole('button', { name: 'Universe' })).toBeTruthy();
    fireEvent.click(within(nav).getByRole('button', { name: /Switch to light theme/ }));
    expect(screen.getByRole('button', { name: /Switch to dark theme/ })).toBeTruthy();
  });
});

describe('TopBar & Hud', () => {
  it('offers focus actions and a way back to the universe', () => {
    seed(baseTask());
    uiActions.openInspector({ kind: 'task', id: 'tsk-1' });
    focusActions.focusTask('tsk-1');
    render(
      <>
        <TopBar />
        <Hud />
      </>,
    );
    expect(screen.getByText('Bomvo')).toBeTruthy();
    expect(screen.getByText('Dashboard build')).toBeTruthy();
    expect(screen.getByText('Add a thing')).toBeTruthy();
    const focusBefore = useFocusStore.getState().focusNonce;
    fireEvent.click(screen.getByRole('button', { name: /Re-focus/ }));
    expect(useFocusStore.getState().focusNonce).toBe(focusBefore + 1);
    expect(useFocusStore.getState().transitioning).toBe(true);
    // Both the top bar and the HUD offer a way back to the universe view.
    fireEvent.click(screen.getAllByRole('button', { name: /Universe view/ })[0]!);
    expect(useFocusStore.getState().focus).toEqual({ kind: 'universe' });
    expect(screen.getByRole('button', { name: /Re-focus/ }).hasAttribute('disabled')).toBe(true);
    const zoomBefore = useFocusStore.getState().zoomNonce;
    fireEvent.click(screen.getByRole('button', { name: /Zoom in/ }));
    expect(useFocusStore.getState().zoomNonce).toBe(zoomBefore + 1);
    expect(useFocusStore.getState().zoomFactor).toBeLessThan(1);
    fireEvent.click(screen.getByRole('button', { name: /Zoom out/ }));
    expect(useFocusStore.getState().zoomFactor).toBeGreaterThan(1);
  });
});

describe('Overlay', () => {
  it('closes through onClose or by returning to the universe view', () => {
    const onClose = vi.fn();
    const { unmount } = render(
      <Overlay title="Things" onClose={onClose}>
        <p>body</p>
      </Overlay>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Things' });
    expect(dialog.getAttribute('aria-modal')).toBe('false');
    // The page itself never scrolls (html/body are overflow:hidden); the panel body does.
    expect(document.body.style.overflow).toBe('');
    expect(dialog.querySelector('.scroll-y')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close panel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    render(<Overlay title="Auto">x</Overlay>);
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(useUiStore.getState().view).toBe('universe');
  });
});

describe('Overlay focus management', () => {
  it('moves focus into modal dialogs, traps Tab and restores focus on close', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'open';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const { unmount } = render(
      <Overlay title="Modal" variant="modal">
        <button type="button">First</button>
        <button type="button">Middle</button>
        <button type="button">Last</button>
      </Overlay>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Modal' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(dialog);

    // Tab from the panel lands on the close button (first control in DOM order).
    fireEvent.keyDown(document, { key: 'Tab' });
    // Wrap: Tab on the last control → first control.
    const close = within(dialog).getByRole('button', { name: 'Close panel' });
    const last = within(dialog).getByRole('button', { name: 'Last' });
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    // Middle elements keep their natural order (no interception).
    const middle = within(dialog).getByRole('button', { name: 'Middle' });
    middle.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(middle);

    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('does not trap focus in non-modal drawers', () => {
    render(
      <Overlay title="Drawer">
        <button type="button">Only</button>
      </Overlay>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Drawer' });
    const only = within(dialog).getAllByRole('button').at(-1)!;
    only.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(only);
  });
});

describe('ViewsHost', () => {
  it('renders the panel for the current view and the shortcuts dialog', () => {
    seed(baseTask());
    uiActions.setView('sessions');
    const { rerender } = render(<ViewsHost />);
    expect(screen.getByRole('dialog', { name: 'Sessions' })).toBeTruthy();
    uiActions.setView('projects');
    rerender(<ViewsHost />);
    expect(screen.getByRole('dialog', { name: 'Projects' })).toBeTruthy();
    uiActions.setView('activity');
    rerender(<ViewsHost />);
    expect(screen.getByRole('dialog', { name: 'Activity' })).toBeTruthy();
    expect(screen.getByText(/Simulated feed/)).toBeTruthy();
    uiActions.setView('settings');
    rerender(<ViewsHost />);
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('form', { name: 'Settings' })).toBeTruthy();
    uiActions.setView('universe');
    uiActions.setShortcutsOpen(true);
    rerender(<ViewsHost />);
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' }).getAttribute('aria-modal')).toBe('true');
  });
});

describe('StateOverlays', () => {
  it('shows loading while the first snapshot is pending', () => {
    useDataStore.getState().reset('demo');
    dataActions.beginConnection('demo');
    render(<StateOverlays />);
    expect(screen.getByText(/Charting the universe/)).toBeTruthy();
    expect(screen.getByText(/Loading the demo universe/)).toBeTruthy();
  });

  it('explains live failures and offers an explicit switch to demo', () => {
    useDataStore.getState().reset('live');
    dataActions.beginConnection('live');
    dataActions.setError('Snapshot request failed (HTTP 503)');
    render(<StateOverlays />);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/Snapshot request failed/)).toBeTruthy();
    expect(screen.getByText(/never falls back to demo data/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Open backend settings/ }));
    expect(useUiStore.getState().view).toBe('settings');
    fireEvent.click(screen.getByRole('button', { name: /Switch to demo data/ }));
    // The explicit switch changes the configured mode; the provider binding
    // then resets the data store (tested separately in useProviderBinding).
    expect(useSettingsStore.getState().backend.mode).toBe('demo');
    act(() => {
      useDataStore.getState().reset('demo');
      dataActions.setError('demo provider failed');
    });
    expect(screen.getByText(/this is a bug, not a connection problem/)).toBeTruthy();
    const nonce = useSettingsStore.getState().backend.reconnectNonce;
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(useSettingsStore.getState().backend.reconnectNonce).toBe(nonce + 1);
  });

  it('renders nothing intrusive when data is ready and announces important events', () => {
    seed(baseTask(), {
      events: [{ id: 'e1', seq: 1, at: NOW, type: 'progress', sessionId: 'ses-1', taskId: 'tsk-1', message: 'working' }],
    });
    render(<StateOverlays />);
    expect(screen.queryByRole('alert')).toBeNull();
    const live = screen.getByRole('status');
    expect(live.textContent).toBe('');
    act(() => {
      dataActions.applyEvent({ id: 'e2', seq: 2, at: NOW + 1, type: 'task_failed', sessionId: 'ses-1', taskId: 'tsk-1', message: 'Could not fix types' });
    });
    expect(live.textContent).toMatch(/Task failed: Could not fix types/);
    act(() => {
      dataActions.setConnection({ ...useDataStore.getState().connection, phase: 'connected' });
    });
    expect(live.textContent).toBe('Task failed: Could not fix types'); // first connection is not announced
    act(() => {
      dataActions.setConnection({ ...useDataStore.getState().connection, phase: 'reconnecting', reconnectAttempt: 1 });
    });
    expect(live.textContent).toBe('Demo data reconnecting');
    act(() => {
      uiActions.announce('Focused session Dashboard build');
    });
    expect(live.textContent).toBe('Focused session Dashboard build');
  });
});

describe('ErrorBoundary', () => {
  it('contains a crashing scene and lets the user retry', () => {
    let shouldThrow = true;
    function Bomb(): null {
      if (shouldThrow) throw new Error('WebGL not available');
      return null;
    }
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary title="The 3D universe could not start">
        <Bomb />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('The 3D universe could not start')).toBeTruthy();
    expect(screen.getByText('WebGL not available')).toBeTruthy();
    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(screen.queryByRole('alert')).toBeNull();
    consoleError.mockRestore();
  });
});

describe('primitives & EventRow', () => {
  it('expose accessible names and states', () => {
    const onSwitch = vi.fn();
    render(
      <>
        <IconButton label="Do it" active>
          x
        </IconButton>
        <Switch label="Shadows" description="Sun shadows" checked={true} onChange={onSwitch} />
        <Segmented label="Quality" value="auto" options={[{ value: 'auto', label: 'Auto' }, { value: 'low', label: 'Low' }]} onChange={() => {}} />
        <ProgressBar value={1.4} />
        <ProgressBar value={-1} />
        <StatusBadge status="failed" />
        <SessionStatusBadge status="disconnected" />
        <Button variant="primary">Save</Button>
        <Dot color="red" pulse />
      </>,
    );
    const icon = screen.getByRole('button', { name: 'Do it' });
    expect(icon.getAttribute('aria-pressed')).toBe('true');
    const sw = screen.getByRole('switch', { name: /Shadows/ });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);
    expect(onSwitch).toHaveBeenCalledWith(false);
    const group = screen.getByRole('group', { name: 'Quality' });
    expect(within(group).getByRole('button', { name: 'Auto' }).getAttribute('aria-pressed')).toBe('true');
    const bars = screen.getAllByRole('progressbar');
    expect(bars[0]!.getAttribute('aria-valuenow')).toBe('100');
    expect(bars[1]!.getAttribute('aria-valuenow')).toBe('0');
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('type')).toBe('button');
    expect(screen.getByText('Failed')).toBeTruthy();
    expect(screen.getByText('Disconnected')).toBeTruthy();
  });

  it('renders every activity type with its own icon and colour, showing the sequence number', () => {
    const types = Object.keys(EVENT_ICON) as ActivityType[];
    expect(types).toHaveLength(14);
    for (const t of types) expect(EVENT_COLOR[t]).toMatch(/^var\(--/);
    seed(baseTask());
    const { container } = render(
      <>
        {types.map((t, i) => (
          <EventRow key={t} event={{ id: `e${i}`, seq: 100 + i, at: NOW - 1000, type: t, sessionId: 'ses-1', taskId: 'tsk-1', message: `msg ${t}` }} now={NOW} />
        ))}
        <EventRow event={{ id: 'x', seq: 1, at: NOW, type: 'error', message: 'no session' }} now={NOW} as="div" />
      </>,
    );
    expect(screen.getByText('msg file_created')).toBeTruthy();
    expect(screen.getByText('#100')).toBeTruthy();
    expect(screen.getAllByText('Bomvo · Dashboard build')).toHaveLength(14);
    const buttons = screen.getAllByRole('button', { name: /msg / });
    expect(buttons).toHaveLength(14);
    expect(buttons.every((b) => b.hasAttribute('disabled'))).toBe(true);
    expect(container.querySelectorAll('svg')).toHaveLength(15);
  });
});
