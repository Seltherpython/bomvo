import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { uiActions } from '@/stores/useUiStore';
import { IconButton } from '@/components/ui/primitives';

interface OverlayProps {
  title: string;
  subtitle?: ReactNode;
  /** Drawer docks to the left; modal is centred. */
  variant?: 'drawer' | 'modal';
  headerExtra?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  onClose?: () => void;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Glass panel floating over the 3D universe. Closing it never touches the
 * camera. Escape and the close button both call `onClose`.
 *
 * Focus moves into the panel when it opens and returns to the trigger when it
 * closes. Modal variants additionally keep Tab inside the dialog.
 */
export function Overlay({ title, subtitle, variant = 'drawer', headerExtra, children, footer, width, onClose }: OverlayProps) {
  const close = onClose ?? (() => uiActions.setView('universe'));
  const ref = useRef<HTMLElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const modal = variant === 'modal';

  useEffect(() => {
    previous.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Focus the panel itself (not its first control) so screen readers announce the title.
    ref.current?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (!modal || e.key !== 'Tab' || !ref.current) return;
      // (jsdom has no layout, so do not filter on visibility here; browsers
      // ignore focus() on hidden elements, which is harmless for wrapping.)
      const nodes = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (nodes.length === 0) {
        e.preventDefault();
        return;
      }
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      // Hand focus back to whatever opened the panel, if it is still in the document.
      const prev = previous.current;
      if (prev && prev.isConnected) prev.focus({ preventScroll: true });
    };
  }, [modal]);

  return (
    <section
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal={modal}
      aria-label={title}
      className={[
        'panel pointer-events-auto absolute z-20 flex flex-col overflow-hidden outline-none',
        variant === 'drawer'
          ? 'top-3 left-3 bottom-3 w-[min(100vw-24px,440px)] anim-slide-left'
          : 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(100vw-32px,760px)] max-h-[min(100vh-48px,860px)] anim-fade-up',
      ].join(' ')}
      style={width ? { width: `min(100vw - 24px, ${width}px)` } : undefined}
    >
      <header className="flex items-start gap-3 px-4 pt-4 pb-3 border-b border-line shrink-0">
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold tracking-tight text-ink leading-tight">{title}</h2>
          {subtitle && <div className="text-[12.5px] text-muted mt-0.5">{subtitle}</div>}
        </div>
        {headerExtra}
        <IconButton label="Close panel" onClick={close}>
          <X size={17} strokeWidth={2} aria-hidden="true" />
        </IconButton>
      </header>
      <div className="scroll-y flex-1 min-h-0">{children}</div>
      {footer && <footer className="shrink-0 border-t border-line px-4 py-3">{footer}</footer>}
    </section>
  );
}
