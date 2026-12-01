import { useEffect, useMemo, useRef } from 'react';
import { createProvider, type MockProviderOptions } from '@/providers/createProvider';
import { useBackendSettings } from '@/stores/useSettingsStore';
import { useDataStore } from '@/stores/useDataStore';
import type { ProviderMode } from '@/types/provider';

type MockOptions = MockProviderOptions;

/**
 * Owns the active provider for the whole app: creates it from the backend
 * settings, connects on mount and feeds every update into the data store.
 * Re-runs when the backend configuration changes (or the user hits
 * "Reconnect"), tearing the old provider down first.
 */
export function useProviderBinding(mockOptions?: MockOptions): void {
  const backend = useBackendSettings();
  const mockRef = useRef<MockOptions | undefined>(mockOptions);
  mockRef.current = mockOptions;

  // `reconnectNonce` is the explicit "reconnect with the same config" signal.
  const { reconnectNonce, ...backendIdentity } = backend;
  const provider = useMemo(
    () => createProvider({ backend: { ...backendIdentity, reconnectNonce }, mock: mockRef.current }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [backendIdentity.mode, backendIdentity.snapshotUrl, backendIdentity.eventsUrl, backendIdentity.replayUrl, backendIdentity.authToken, reconnectNonce],
  );

  useEffect(() => {
    const mode: ProviderMode = provider.mode;
    const store = useDataStore.getState();
    store.reset(mode);
    store.beginConnection(mode);

    const unsubscribe = provider.subscribe((update) => {
      useDataStore.getState().applyUpdate(update);
    });

    let cancelled = false;
    provider
      .connect()
      .then((snapshot) => {
        if (cancelled) return;
        useDataStore.getState().applySnapshot(snapshot);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Could not connect to the data provider';
        const state = provider.getConnectionState();
        useDataStore.getState().setConnection({
          ...state,
          phase: 'error',
          error: message,
          message: state.message || 'Connection failed',
        });
        useDataStore.getState().setError(message);
      });

    return () => {
      cancelled = true;
      // Disconnect first so the store learns the stream is down even when no
      // other provider takes over (e.g. the whole app unmounting).
      provider.disconnect();
      unsubscribe();
    };
  }, [provider]);
}
