import { lazy, Suspense, useEffect, useRef } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { StatusBar } from '@/components/layout/StatusBar';
import { Hud } from '@/components/layout/Hud';
import { Inspector } from '@/components/layout/Inspector';
import { ViewsHost } from '@/components/layout/ViewsHost';
import { StateOverlays } from '@/components/layout/StateOverlays';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Spinner } from '@/components/ui/primitives';
import { useProviderBinding } from '@/hooks/useProviderBinding';
import { useApplyTheme } from '@/hooks/useTheme';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { uiActions } from '@/stores/useUiStore';

// The 3D stack (three + R3F, ~320 kB gzipped) is loaded on its own so the
// chrome and panels paint first; the fallback below shows while it arrives.
const UniverseScene = lazy(() => import('@/scenes/UniverseScene').then((m) => ({ default: m.UniverseScene })));

export function App() {
  useApplyTheme();
  useProviderBinding();
  useKeyboardShortcuts();
  const overlayRef = useRef<HTMLDivElement | null>(null);

  // Start collapsed on narrow screens so the universe stays the focus.
  useEffect(() => {
    if (window.innerWidth < 900) uiActions.setSidebarCollapsed(true);
  }, []);

  return (
    <div className="h-full w-full flex flex-col bg-bg text-ink">
      <div className="flex flex-1 min-h-0">
        <a
          href="#universe"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 btn btn-primary"
          onClick={(e) => {
            e.preventDefault();
            uiActions.setView('universe');
            uiActions.closeInspector();
          }}
        >
          Skip to the universe
        </a>
        <Sidebar />
        <main id="universe" className="relative flex-1 min-w-0 min-h-0" aria-label="Universe">
          <div
            className="canvas-host absolute inset-0"
            role="application"
            aria-label="3D globe of coding sessions. Drag to spin the globe, scroll or pinch to zoom. The Sessions panel lists every island for keyboard users."
          >
            <ErrorBoundary title="The 3D universe could not start">
              <Suspense fallback={<SceneFallback />}>
                <UniverseScene overlayRef={overlayRef} />
              </Suspense>
            </ErrorBoundary>
          </div>
          {/* Portal for drei <Html> labels — must sit above the canvas, below the chrome. */}
          <div ref={overlayRef} className="overlay-root z-[5]" />
          <TopBar />
          <Hud />
          <Inspector />
          <ViewsHost />
          <StateOverlays />
        </main>
      </div>
      <StatusBar />
    </div>
  );
}

function SceneFallback() {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none" role="status" aria-live="polite">
      <div className="glass rounded-2xl px-5 py-4 anim-fade-up">
        <Spinner label="Preparing the universe…" />
      </div>
    </div>
  );
}
