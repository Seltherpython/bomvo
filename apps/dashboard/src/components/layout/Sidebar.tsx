import { Activity, FolderKanban, Globe, Moon, Orbit, PanelLeftClose, PanelLeftOpen, Settings2, Sun } from 'lucide-react';
import { uiActions, useSidebarCollapsed, useView, type ViewId } from '@/stores/useUiStore';
import { useSessionStats } from '@/stores/selectors';
import { useConnection } from '@/stores/useConnection';
import { settingsActions, useThemePreference } from '@/stores/useSettingsStore';
import { Logo } from './Logo';
import { Dot } from '@/components/ui/primitives';

const NAV: Array<{ id: ViewId; label: string; icon: typeof Orbit; hint: string }> = [
  { id: 'universe', label: 'Universe', icon: Orbit, hint: 'U' },
  { id: 'sessions', label: 'Sessions', icon: Globe, hint: 'S' },
  { id: 'projects', label: 'Projects', icon: FolderKanban, hint: 'P' },
  { id: 'activity', label: 'Activity', icon: Activity, hint: 'A' },
  { id: 'settings', label: 'Settings', icon: Settings2, hint: ',' },
];

export function Sidebar() {
  const view = useView();
  const collapsed = useSidebarCollapsed();
  const stats = useSessionStats();
  const connection = useConnection();
  const theme = useThemePreference();
  const resolved = theme === 'system' ? 'dark' : theme;

  return (
    <nav
      aria-label="Primary"
      className={[
        'shrink-0 flex flex-col h-full border-r border-line bg-elev/90 backdrop-blur-md transition-[width] duration-200 ease-out',
        collapsed ? 'w-[64px]' : 'w-[232px]',
      ].join(' ')}
    >
      <div className={['flex items-center h-14 shrink-0', collapsed ? 'justify-center' : 'gap-2.5 px-4'].join(' ')}>
        <Logo />
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold tracking-tight leading-none text-ink">Bomvo</div>
            <div className="text-[10.5px] uppercase tracking-[0.12em] text-faint mt-1">Agent universe</div>
          </div>
        )}
      </div>

      <ul className="flex flex-col gap-1 px-2 pt-2" role="list">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          const count = item.id === 'sessions' ? stats.active : null;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => uiActions.setView(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsed ? item.label : undefined}
                title={collapsed ? item.label : undefined}
                className={[
                  'group relative flex items-center w-full gap-3 rounded-[10px] px-2.5 h-10 text-[13.5px] font-medium transition-colors duration-150',
                  collapsed ? 'justify-center' : '',
                  active ? 'bg-active text-ink' : 'text-muted hover:text-ink hover:bg-hover',
                ].join(' ')}
              >
                {active && <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r bg-accent" aria-hidden="true" />}
                <Icon size={18} strokeWidth={1.9} className={active ? 'text-accent' : ''} aria-hidden="true" />
                {!collapsed && <span className="flex-1 min-w-0 truncate">{item.label}</span>}
                {!collapsed && count !== null && count > 0 && (
                  <span className="text-[11px] tabular text-faint group-hover:text-muted" aria-label={`${count} active`}>
                    {count}
                  </span>
                )}
                {!collapsed && (
                  <kbd className="kbd opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" aria-hidden="true">
                    {item.hint}
                  </kbd>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto px-2 pb-3 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => uiActions.setView('settings')}
          className={[
            'flex items-center gap-2.5 rounded-[10px] px-2.5 h-10 text-left transition-colors',
            collapsed ? 'justify-center' : '',
            view === 'settings' ? 'bg-active' : 'hover:bg-hover',
          ].join(' ')}
          aria-label={collapsed ? `Mode: ${connection.mode === 'demo' ? 'Demo data' : 'Live'}` : undefined}
          title="Backend connection — opens Settings"
        >
          <Dot color={connection.tone === 'ok' ? 'var(--status-completed)' : connection.tone === 'warn' ? 'var(--status-working)' : connection.tone === 'off' ? 'var(--status-failed)' : 'var(--ink-faint)'} pulse={connection.phase === 'connecting' || connection.phase === 'reconnecting'} />
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-ink truncate">
                {connection.mode === 'demo' ? 'Demo data' : 'Live backend'}
              </span>
              <span className="block text-[11px] text-faint truncate">{connection.label}</span>
            </span>
          )}
        </button>
        <div className={['flex items-center gap-1 pt-1', collapsed ? 'flex-col' : 'justify-between'].join(' ')}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => settingsActions.setTheme(resolved === 'dark' ? 'light' : 'dark')}
            aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={resolved === 'dark' ? 'Light theme (T)' : 'Dark theme (T)'}
          >
            {resolved === 'dark' ? <Sun size={17} strokeWidth={1.9} aria-hidden="true" /> : <Moon size={17} strokeWidth={1.9} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => uiActions.toggleSidebar()}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={17} strokeWidth={1.9} aria-hidden="true" /> : <PanelLeftClose size={17} strokeWidth={1.9} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </nav>
  );
}
