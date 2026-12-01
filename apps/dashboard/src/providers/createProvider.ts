import type { BomvoProvider } from '@/types/provider';
import type { BackendSettings } from '@/stores/useSettingsStore';
import { LiveBomvoProvider } from './LiveBomvoProvider';
import { MockBomvoProvider } from './MockBomvoProvider';

export type MockProviderOptions = ConstructorParameters<typeof MockBomvoProvider>[0];

export interface CreateProviderOptions {
  backend: Pick<
    BackendSettings,
    'mode' | 'snapshotUrl' | 'eventsUrl' | 'replayUrl' | 'authToken' | 'reconnectNonce'
  >;
  /** Overrides for tests. */
  mock?: MockProviderOptions;
}

/**
 * The only place that decides which provider the app talks to. Switching the
 * backend mode in settings rebuilds the provider; nothing else in the UI
 * knows about mock vs. live.
 */
export function createProvider(options: CreateProviderOptions): BomvoProvider {
  if (options.backend.mode === 'live') {
    return new LiveBomvoProvider({
      snapshotUrl: options.backend.snapshotUrl.trim(),
      eventsUrl: options.backend.eventsUrl.trim(),
      replayUrl: options.backend.replayUrl.trim() || undefined,
      authToken: options.backend.authToken.trim() || undefined,
    });
  }
  return new MockBomvoProvider(options.mock);
}
