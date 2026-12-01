import { useMemo } from 'react';
import { useDataStore } from './useDataStore';
import type { ConnectionPhase, ProviderMode, SequenceGap } from '@/types/provider';

export type ConnectionTone = 'ok' | 'warn' | 'off' | 'unknown';

export interface ConnectionSummary {
  mode: ProviderMode;
  phase: ConnectionPhase;
  tone: ConnectionTone;
  /** One-line label for pills and the status bar. */
  label: string;
  /** Longer explanation, shown in tooltips and settings. */
  detail: string;
  error?: string;
  lastEventAt: number | null;
  lastSeq: number | null;
  reconnectAttempt: number;
  reconnectsInMs?: number;
  gap: SequenceGap | null | undefined;
  /** True while the provider is still delivering the first snapshot. */
  loading: boolean;
}

const TONE_BY_PHASE: Record<ConnectionPhase, ConnectionTone> = {
  idle: 'unknown',
  connecting: 'warn',
  connected: 'ok',
  reconnecting: 'warn',
  error: 'off',
  disconnected: 'off',
};

function describe(phase: ConnectionPhase, mode: ProviderMode, attempt: number): string {
  switch (phase) {
    case 'idle':
      return mode === 'demo' ? 'Demo data ready' : 'Not connected';
    case 'connecting':
      return 'Connecting…';
    case 'connected':
      return mode === 'demo' ? 'Simulated events' : 'Streaming events';
    case 'reconnecting':
      return `Reconnecting (attempt ${attempt})`;
    case 'error':
      return 'Unavailable';
    case 'disconnected':
      return 'Disconnected';
  }
}

/** Human-readable summary of the backend/agent connection for the chrome. */
export function useConnection(): ConnectionSummary {
  const connection = useDataStore((s) => s.connection);
  const status = useDataStore((s) => s.status);
  return useMemo(
    () => ({
      mode: connection.mode,
      phase: connection.phase,
      tone: TONE_BY_PHASE[connection.phase],
      label: describe(connection.phase, connection.mode, connection.reconnectAttempt),
      detail: connection.message,
      error: connection.error,
      lastEventAt: connection.lastEventAt,
      lastSeq: connection.lastSeq,
      reconnectAttempt: connection.reconnectAttempt,
      reconnectsInMs: connection.reconnectsInMs,
      gap: connection.gap,
      loading: status === 'loading',
    }),
    [connection, status],
  );
}
