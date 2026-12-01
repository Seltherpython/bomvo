import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useProviderBinding } from '../useProviderBinding';
import { createProvider } from '@/providers/createProvider';
import { LiveBomvoProvider } from '@/providers/LiveBomvoProvider';
import { MockBomvoProvider } from '@/providers/MockBomvoProvider';
import { settingsActions, useSettingsStore } from '@/stores/useSettingsStore';
import { useDataStore } from '@/stores/useDataStore';

const flush = () => new Promise((r) => setTimeout(r, 20));

describe('createProvider', () => {
  it('picks the provider from settings and normalises URLs', () => {
    const demo = { mode: 'demo' as const, snapshotUrl: '', eventsUrl: '', replayUrl: '', authToken: '', reconnectNonce: 0 };
    expect(createProvider({ backend: demo })).toBeInstanceOf(MockBomvoProvider);
    const live = createProvider({
      backend: { mode: 'live', snapshotUrl: ' https://x.test/s ', eventsUrl: ' wss://x.test/e ', replayUrl: '  ', authToken: ' tok ', reconnectNonce: 0 },
    }) as LiveBomvoProvider;
    expect(live).toBeInstanceOf(LiveBomvoProvider);
    expect(live.mode).toBe('live');
  });
});

describe('useProviderBinding', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsActions.setBackend({ mode: 'demo', snapshotUrl: '', eventsUrl: '', replayUrl: '', authToken: '' });
    useDataStore.getState().reset('demo');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('feeds the demo snapshot into the store and labels the mode', async () => {
    const { unmount } = renderHook(() => useProviderBinding({ latencyMs: 0, simulate: false }));
    expect(useDataStore.getState().status).toBe('loading');
    expect(useDataStore.getState().mode).toBe('demo');
    await waitFor(() => expect(useDataStore.getState().status).toBe('ready'));
    const s = useDataStore.getState();
    expect(s.mode).toBe('demo');
    expect(s.connection.mode).toBe('demo');
    expect(s.connection.phase).toBe('connected');
    expect(s.connection.message).toMatch(/demo/i);
    expect(Object.keys(s.sessions).length).toBeGreaterThan(3);
    expect(s.events.length).toBeGreaterThan(0);
    unmount();
    expect(useDataStore.getState().connection.phase).toBe('disconnected');
  });

  it('reports a live backend failure explicitly and never shows demo data', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, statusText: 'Service Unavailable', json: async () => ({}) })));
    settingsActions.setBackend({ mode: 'live', snapshotUrl: 'https://backend.test/snapshot', eventsUrl: 'wss://backend.test/events' });
    renderHook(() => useProviderBinding({ latencyMs: 0, simulate: false }));
    await waitFor(() => expect(useDataStore.getState().status).toBe('error'));
    const s = useDataStore.getState();
    expect(s.mode).toBe('live');
    expect(s.connection.phase).toBe('error');
    expect(s.connection.error).toMatch(/503/);
    expect(s.error).toMatch(/503/);
    expect(Object.keys(s.sessions)).toHaveLength(0);
    expect(s.events).toHaveLength(0);
  });

  it('rebuilds the provider when the configuration changes', async () => {
    const { rerender } = renderHook(() => useProviderBinding({ latencyMs: 0, simulate: false }));
    await waitFor(() => expect(useDataStore.getState().status).toBe('ready'));
    const first = useDataStore.getState().events.length;
    expect(first).toBeGreaterThan(0);

    // Hitting "Reconnect" with the same configuration tears down and reconnects.
    const nonce = useSettingsStore.getState().backend.reconnectNonce;
    act(() => {
      settingsActions.reconnect();
    });
    rerender();
    expect(useSettingsStore.getState().backend.reconnectNonce).toBe(nonce + 1);
    await waitFor(() => expect(useDataStore.getState().status).toBe('ready'));
    expect(useDataStore.getState().events.length).toBe(first);

    // Switching to live without URLs is an explicit configuration error.
    act(() => {
      settingsActions.setBackend({ mode: 'live', snapshotUrl: '', eventsUrl: '' });
    });
    rerender();
    await waitFor(() => expect(useDataStore.getState().status).toBe('error'));
    expect(useDataStore.getState().mode).toBe('live');
    expect(useDataStore.getState().connection.error).toMatch(/not configured/);
    expect(useDataStore.getState().events).toHaveLength(0);

    // Switching back to demo is equally explicit and repopulates the store.
    act(() => {
      settingsActions.setBackend({ mode: 'demo' });
    });
    rerender();
    await waitFor(() => expect(useDataStore.getState().status).toBe('ready'));
    expect(useDataStore.getState().mode).toBe('demo');
    expect(useDataStore.getState().events.length).toBe(first);
    await flush();
  });
});
