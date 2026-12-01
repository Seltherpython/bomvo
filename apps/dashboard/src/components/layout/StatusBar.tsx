import { Keyboard } from 'lucide-react';
import { uiActions, useLegendOpen } from '@/stores/useUiStore';
import { useConnection } from '@/stores/useConnection';
import { useAgentConnection } from '@/stores/selectors';
import { formatRelative } from '@/lib/time';
import { Dot } from '@/components/ui/primitives';
import { useNow } from '@/hooks/useNow';

const LEGEND = [
  { label: 'Planned', color: 'var(--planned)' },
  { label: 'Working', color: 'var(--working)' },
  { label: 'Completed', color: 'var(--completed)' },
  { label: 'Failed', color: 'var(--failed)' },
];

export function StatusBar() {
  const legendOpen = useLegendOpen();
  const connection = useConnection();
  const agents = useAgentConnection();
  const now = useNow(10_000);

  const toneColor =
    connection.tone === 'ok'
      ? 'var(--completed)'
      : connection.tone === 'warn'
        ? 'var(--working)'
        : connection.tone === 'off'
          ? 'var(--failed)'
          : 'var(--ink-faint)';
  const agentColor =
    agents.tone === 'ok'
      ? 'var(--completed)'
      : agents.tone === 'warn'
        ? 'var(--working)'
        : agents.tone === 'off'
          ? 'var(--failed)'
          : 'var(--ink-faint)';

  return (
    <footer
      className="shrink-0 h-8 flex items-center gap-4 px-3 border-t border-line bg-elev/90 backdrop-blur-md text-[11.5px] text-muted"
      aria-label="Status bar"
    >
      <button
        type="button"
        onClick={() => uiActions.toggleLegend()}
        className="flex items-center gap-3 rounded-md px-1.5 h-6 hover:bg-hover transition-colors"
        aria-pressed={legendOpen}
        title="Toggle building legend (L)"
      >
        <span className="font-semibold uppercase tracking-[0.08em] text-faint text-[10px]">Legend</span>
        {legendOpen && (
          <span className="flex items-center gap-3">
            {LEGEND.map((item) => (
              <span key={item.label} className="flex items-center gap-1.5">
                <Dot color={item.color} />
                {item.label}
              </span>
            ))}
          </span>
        )}
      </button>

      <span className="mx-1 h-3.5 w-px bg-line" aria-hidden="true" />

      <span className="flex items-center gap-1.5" title={connection.detail}>
        <Dot color={toneColor} pulse={connection.phase === 'connecting' || connection.phase === 'reconnecting'} />
        <span className="font-medium text-ink/90">Backend:</span>
        <span>{connection.mode === 'demo' ? 'Demo (mock provider)' : 'Live'}</span>
        <span className="text-faint">· {connection.label}</span>
      </span>

      <span className="flex items-center gap-1.5" title="Derived from reported session statuses">
        <Dot color={agentColor} />
        <span className="font-medium text-ink/90">Agents:</span>
        <span>{agents.label}</span>
      </span>

      <span className="flex items-center gap-1.5 tabular">
        <span className="font-medium text-ink/90">Last event:</span>
        <span>{connection.lastEventAt ? `${formatRelative(connection.lastEventAt, now)} (seq ${connection.lastSeq ?? '–'})` : 'none yet'}</span>
      </span>

      <span className="ml-auto flex items-center gap-2">
        {connection.gap && (
          <span className="text-working" title={`Missed events ${connection.gap.from}–${connection.gap.to}${connection.gap.replayed ? ' (replayed)' : ''}`}>
            Gap {connection.gap.from}–{connection.gap.to}
            {connection.gap.replayed ? ' · replayed' : ' · not replayed'}
          </span>
        )}
        <button
          type="button"
          onClick={() => uiActions.setShortcutsOpen(true)}
          className="flex items-center gap-1 rounded-md px-1.5 h-6 hover:bg-hover hover:text-ink transition-colors"
        >
          <Keyboard size={13} strokeWidth={1.9} aria-hidden="true" />
          <span>Shortcuts</span>
          <kbd className="kbd">?</kbd>
        </button>
      </span>
    </footer>
  );
}
