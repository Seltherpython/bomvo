import { useShortcutsOpen, useView } from '@/stores/useUiStore';
import { SessionsPanel } from '@/panels/SessionsPanel';
import { ProjectsPanel } from '@/panels/ProjectsPanel';
import { ActivityPanel } from '@/panels/ActivityPanel';
import { SettingsPanel } from '@/panels/SettingsPanel';
import { ShortcutsDialog } from '@/panels/ShortcutsDialog';

/** Draws floating over the universe (except the inspector, which lives on the right). */
export function ViewsHost() {
  const view = useView();
  const shortcutsOpen = useShortcutsOpen();
  return (
    <>
      {view === 'sessions' && <SessionsPanel />}
      {view === 'projects' && <ProjectsPanel />}
      {view === 'activity' && <ActivityPanel />}
      {view === 'settings' && <SettingsPanel />}
      {shortcutsOpen && <ShortcutsDialog />}
    </>
  );
}
