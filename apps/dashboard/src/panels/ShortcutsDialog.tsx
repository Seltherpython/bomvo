import { Overlay } from '@/components/layout/Overlay';
import { Kbd } from '@/components/ui/primitives';
import { SHORTCUTS, type Shortcut } from '@/hooks/useKeyboardShortcuts';
import { uiActions } from '@/stores/useUiStore';

const GROUPS: Shortcut['group'][] = ['Navigation', 'Camera', 'Interface'];

export function ShortcutsDialog() {
  return (
    <Overlay title="Keyboard shortcuts" subtitle="Everything here is also available with the mouse." variant="modal" onClose={() => uiActions.setShortcutsOpen(false)}>
      <div className="px-5 py-5 grid grid-cols-1 sm:grid-cols-3 gap-6">
        {GROUPS.map((group) => (
          <section key={group} aria-labelledby={`sc-${group}`}>
            <h3 id={`sc-${group}`} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint mb-2">
              {group}
            </h3>
            <ul className="flex flex-col gap-2" role="list">
              {SHORTCUTS.filter((s) => s.group === group).map((s) => (
                <li key={s.label} className="flex items-center justify-between gap-3 text-[13px]">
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
        ))}
      </div>
    </Overlay>
  );
}
