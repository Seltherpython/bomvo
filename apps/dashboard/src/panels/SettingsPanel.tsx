import { useEffect, useState, type FormEvent } from 'react';
import { Plug, RefreshCw, ServerCrash } from 'lucide-react';
import { Overlay } from '@/components/layout/Overlay';
import { Button, Dot, Field, SectionTitle, Segmented, Switch } from '@/components/ui/primitives';
import { settingsActions, useBackendSettings, useCameraSettings, useThemePreference, useVisualizationSettings } from '@/stores/useSettingsStore';
import { useConnection } from '@/stores/useConnection';
import { SHORTCUTS } from '@/hooks/useKeyboardShortcuts';
import { Kbd } from '@/components/ui/primitives';

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex items-center gap-3 py-2 border-b border-line last:border-b-0">
      <span className="text-[13px] text-ink w-[120px] shrink-0">{label}</span>
      <input type="range" className="range flex-1" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
      <span className="text-[12px] text-muted tabular w-[48px] text-right">{format(value)}</span>
    </label>
  );
}

const VERSION = '0.1.0';

export function SettingsPanel() {
  const theme = useThemePreference();
  const camera = useCameraSettings();
  const viz = useVisualizationSettings();
  const backend = useBackendSettings();
  const connection = useConnection();

  // Local form state: the backend configuration is applied explicitly.
  const [form, setForm] = useState({
    mode: backend.mode,
    snapshotUrl: backend.snapshotUrl,
    eventsUrl: backend.eventsUrl,
    replayUrl: backend.replayUrl,
    authToken: backend.authToken,
  });
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    setForm({ mode: backend.mode, snapshotUrl: backend.snapshotUrl, eventsUrl: backend.eventsUrl, replayUrl: backend.replayUrl, authToken: backend.authToken });
    setTouched(false);
  }, [backend]);

  const dirty =
    touched &&
    (form.mode !== backend.mode ||
      form.snapshotUrl !== backend.snapshotUrl ||
      form.eventsUrl !== backend.eventsUrl ||
      form.replayUrl !== backend.replayUrl ||
      form.authToken !== backend.authToken);

  const applyBackend = (e?: FormEvent) => {
    e?.preventDefault();
    settingsActions.setBackend({ ...form });
    settingsActions.reconnect();
    setTouched(false);
  };

  const liveInvalid = form.mode === 'live' && (!form.snapshotUrl.trim() || !form.eventsUrl.trim());

  return (
    <Overlay title="Settings" subtitle="Preferences apply immediately. Backend changes are applied when you connect." variant="modal">
      <form onSubmit={applyBackend} aria-label="Settings" className="px-5 py-5 flex flex-col gap-7">
        <section aria-labelledby="set-appearance">
          <SectionTitle>Appearance</SectionTitle>
          <div className="flex items-center justify-between gap-3">
            <div className="text-[13px] text-ink">
              Theme
              <p className="field-hint">Dark is a dusk world with lit windows; light is a bright day on the water.</p>
            </div>
            <Segmented
              label="Theme"
              value={theme}
              onChange={(v) => settingsActions.setTheme(v)}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
                { value: 'system', label: 'System' },
              ]}
            />
          </div>
        </section>

        <section aria-labelledby="set-camera">
          <SectionTitle>Camera</SectionTitle>
          <div>
            <Switch label="Smooth transitions" description="The globe swings an island to the front and glides in when you select it; off = instant jumps." checked={camera.smoothTransitions} onChange={(v) => settingsActions.setCamera({ smoothTransitions: v })} />
            <Switch label="Damping" description="The globe keeps a little momentum after you let go of a drag, and zoom eases in." checked={camera.damping} onChange={(v) => settingsActions.setCamera({ damping: v })} />
            <Switch label="Idle auto-spin" description="Slowly turn the globe while you are not interacting." checked={camera.idleAutoRotate} onChange={(v) => settingsActions.setCamera({ idleAutoRotate: v })} />
            <div className="flex items-center justify-between gap-3 py-2.5 border-b border-line">
              <div className="text-[13px] text-ink">
                Reduce motion
                <p className="field-hint">Disables camera tweens, waves, sway and pulsing effects.</p>
              </div>
              <Segmented
                label="Reduce motion"
                value={camera.reduceMotion}
                onChange={(v) => settingsActions.setCamera({ reduceMotion: v })}
                options={[
                  { value: 'system', label: 'System' },
                  { value: 'on', label: 'On' },
                  { value: 'off', label: 'Off' },
                ]}
              />
            </div>
            <Slider label="Drag sensitivity" value={camera.rotateSpeed} min={0.3} max={1.5} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => settingsActions.setCamera({ rotateSpeed: v })} />
            <Slider label="Zoom speed" value={camera.zoomSpeed} min={0.5} max={2} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => settingsActions.setCamera({ zoomSpeed: v })} />
          </div>
        </section>

        <section aria-labelledby="set-viz">
          <SectionTitle>Visualization</SectionTitle>
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-line">
            <div className="text-[13px] text-ink">
              Quality
              <p className="field-hint">Auto lowers the render resolution on slow devices. Low also disables shadows.</p>
            </div>
            <Segmented
              label="Quality"
              value={viz.quality}
              onChange={(v) => settingsActions.setVisualization({ quality: v })}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'high', label: 'High' },
                { value: 'low', label: 'Low' },
              ]}
            />
          </div>
          <Switch label="Shadows" description="Sun shadows that follow the camera target." checked={viz.shadows} onChange={(v) => settingsActions.setVisualization({ shadows: v })} />
          <Switch label="Island labels" description="Name plates above each island." checked={viz.labels} onChange={(v) => settingsActions.setVisualization({ labels: v })} />
          <Switch label="Ambient motion" description="Waves, tree sway, drifting clouds, beacons and smoke." checked={viz.ambientMotion} onChange={(v) => settingsActions.setVisualization({ ambientMotion: v })} />
          <div className="flex items-center justify-between gap-3 py-2.5">
            <div className="text-[13px] text-ink">
              Vegetation
              <p className="field-hint">How lush the islands are.</p>
            </div>
            <Segmented
              label="Vegetation density"
              value={viz.vegetation}
              onChange={(v) => settingsActions.setVisualization({ vegetation: v })}
              options={[
                { value: 'sparse', label: 'Sparse' },
                { value: 'normal', label: 'Normal' },
                { value: 'lush', label: 'Lush' },
              ]}
            />
          </div>
        </section>

        <section aria-labelledby="set-backend">
          <SectionTitle>Backend connection</SectionTitle>
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-line">
            <div className="text-[13px] text-ink">
              Data source
              <p className="field-hint">
                Demo uses a built-in mock universe. Live talks to a Bomvo backend over HTTP + WebSocket. The dashboard never
                falls back to demo data silently.
              </p>
            </div>
            <Segmented
              label="Data source"
              value={form.mode}
              onChange={(v) => {
                setForm((f) => ({ ...f, mode: v }));
                setTouched(true);
              }}
              options={[
                { value: 'demo', label: 'Demo' },
                { value: 'live', label: 'Live' },
              ]}
            />
          </div>

          {form.mode === 'live' ? (
            <div className="flex flex-col gap-3 mt-3">
              <Field label="Snapshot URL" htmlFor="be-snapshot" hint="HTTP GET returning the full universe state. Path is defined by your backend.">
                <input
                  id="be-snapshot"
                  className="input input-mono"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://api.example.com/…"
                  value={form.snapshotUrl}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, snapshotUrl: e.target.value }));
                    setTouched(true);
                  }}
                  aria-invalid={liveInvalid && !form.snapshotUrl.trim()}
                />
              </Field>
              <Field label="Events WebSocket URL" htmlFor="be-events" hint="Live event stream; one JSON event per message.">
                <input
                  id="be-events"
                  className="input input-mono"
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="wss://api.example.com/…"
                  value={form.eventsUrl}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, eventsUrl: e.target.value }));
                    setTouched(true);
                  }}
                  aria-invalid={liveInvalid && !form.eventsUrl.trim()}
                />
              </Field>
              <Field label="Replay URL template (optional)" htmlFor="be-replay" hint="Fills events missed during a reconnect. {fromSeq} is replaced with the last sequence number.">
                <input
                  id="be-replay"
                  className="input input-mono"
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://api.example.com/events?after={fromSeq}"
                  value={form.replayUrl}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, replayUrl: e.target.value }));
                    setTouched(true);
                  }}
                />
              </Field>
              <Field label="Bearer token (optional)" htmlFor="be-token" hint="Sent as Authorization: Bearer … with snapshot and replay requests. Stored in this browser only.">
                <input
                  id="be-token"
                  className="input input-mono"
                  type="password"
                  autoComplete="off"
                  value={form.authToken}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, authToken: e.target.value }));
                    setTouched(true);
                  }}
                />
              </Field>
              {liveInvalid && <p className="text-[12.5px] text-failed">Both the snapshot URL and the events URL are required for live mode.</p>}
            </div>
          ) : (
            <p className="text-[12.5px] text-muted mt-3">
              Demo mode shows a hand-written universe with simulated events so every part of the dashboard can be explored
              without a backend. It is labelled as demo everywhere it appears.
            </p>
          )}

          <div className="mt-4 rounded-xl border border-line bg-sunken px-3.5 py-3 text-[12.5px]" aria-live="polite">
            <div className="flex items-center gap-2">
              <Dot
                color={
                  connection.tone === 'ok' ? 'var(--status-completed)' : connection.tone === 'warn' ? 'var(--status-working)' : 'var(--status-failed)'
                }
                pulse={connection.phase === 'connecting' || connection.phase === 'reconnecting'}
              />
              <span className="font-medium text-ink">
                {connection.mode === 'demo' ? 'Demo' : 'Live'} · {connection.label}
              </span>
              <span className="ml-auto text-faint tabular">seq {connection.lastSeq ?? '–'}</span>
            </div>
            <p className="text-muted mt-1">{connection.detail}</p>
            {connection.error && (
              <p className="flex items-start gap-1.5 text-failed mt-1.5">
                <ServerCrash size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                {connection.error}
              </p>
            )}
            {connection.gap && (
              <p className="text-working mt-1.5">
                Missed events {connection.gap.from}–{connection.gap.to}
                {connection.gap.replayed ? ' were replayed.' : ' could not be replayed.'}
              </p>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <Button type="submit" variant="primary" disabled={!dirty || liveInvalid}>
              <Plug size={14} aria-hidden="true" />
              {dirty ? 'Apply & connect' : 'Connected configuration'}
            </Button>
            <Button type="button" onClick={() => settingsActions.reconnect()} title="Tear down and reconnect with the saved configuration">
              <RefreshCw size={14} aria-hidden="true" />
              Reconnect
            </Button>
            {backend.mode === 'live' && connection.phase === 'error' && (
              <Button type="button" variant="danger" onClick={() => settingsActions.setBackend({ mode: 'demo' })}>
                Switch to demo data
              </Button>
            )}
          </div>
        </section>

        <section aria-labelledby="set-shortcuts">
          <SectionTitle>Keyboard shortcuts</SectionTitle>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5" role="list">
            {SHORTCUTS.map((s) => (
              <li key={s.label} className="flex items-center justify-between gap-3 text-[12.5px]">
                <span className="text-muted">{s.label}</span>
                <span className="flex items-center gap-1">
                  {s.keys.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <footer className="flex items-center justify-between gap-3 border-t border-line pt-4 text-[12px] text-faint">
          <span>
            Bomvo dashboard {VERSION} · MIT licensed ·{' '}
            <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => settingsActions.resetSettings()}>
              Reset preferences
            </button>
          </span>
        </footer>
      </form>
    </Overlay>
  );
}
