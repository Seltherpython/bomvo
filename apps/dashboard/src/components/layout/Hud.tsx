import { Focus, Maximize2, Minus, Plus } from 'lucide-react';
import { focusActions, useFocus, useTransitioning } from '@/stores/useFocusStore';

/** Camera controls and a one-line hint, floating over the universe. */
export function Hud() {
  const focus = useFocus();
  const transitioning = useTransitioning();
  return (
    <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex flex-col items-end gap-2">
      <div className="glass rounded-xl p-1 flex items-center gap-0.5 pointer-events-auto anim-fade-up">
        <button
          type="button"
          className="icon-btn"
          onClick={() => focusActions.requestZoom(0.8)}
          aria-label="Zoom in"
          title="Zoom in"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => focusActions.requestZoom(1.25)}
          aria-label="Zoom out"
          title="Zoom out"
        >
          <Minus size={16} strokeWidth={2} aria-hidden="true" />
        </button>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <button
          type="button"
          className="icon-btn"
          onClick={() => focusActions.reFocus()}
          aria-label="Re-focus selection"
          title="Re-focus selection (F)"
          disabled={focus.kind === 'universe'}
        >
          <Focus size={16} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => focusActions.focusUniverse()}
          aria-label="Universe view"
          title="Universe view (U)"
          disabled={focus.kind === 'universe'}
        >
          <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <p className="glass rounded-lg px-2.5 py-1.5 text-[11px] text-muted max-w-[320px] text-right" aria-hidden="true">
        {transitioning ? 'Moving to target…' : 'Drag to spin the globe · Scroll or pinch to zoom · Click an island or building to inspect it'}
      </p>
    </div>
  );
}
