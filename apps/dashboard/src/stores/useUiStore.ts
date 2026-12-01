import { create } from 'zustand';

export type ViewId = 'universe' | 'sessions' | 'projects' | 'activity' | 'settings';

export interface InspectorTarget {
  kind: 'task' | 'session';
  id: string;
}

export interface UiState {
  view: ViewId;
  inspector: InspectorTarget | null;
  sidebarCollapsed: boolean;
  shortcutsOpen: boolean;
  legendOpen: boolean;
  /** Small toast line announced to screen readers (new events, mode changes). */
  announcement: string | null;
  announcementNonce: number;
}

export interface UiActions {
  setView: (view: ViewId) => void;
  openInspector: (target: InspectorTarget) => void;
  closeInspector: () => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  toggleLegend: () => void;
  announce: (message: string) => void;
}

export type UiStore = UiState & UiActions;

export const useUiStore = create<UiStore>()((set) => ({
  view: 'universe',
  inspector: null,
  sidebarCollapsed: false,
  shortcutsOpen: false,
  legendOpen: true,
  announcement: null,
  announcementNonce: 0,

  // Drawers (sessions/projects/activity/settings) float over the universe;
  // "universe" simply means "no drawer open". The inspector is independent.
  setView: (view) => set({ view }),
  openInspector: (target) => set({ inspector: target }),
  closeInspector: () => set({ inspector: null }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  toggleLegend: () => set((s) => ({ legendOpen: !s.legendOpen })),
  announce: (message) => set((s) => ({ announcement: message, announcementNonce: s.announcementNonce + 1 })),
}));

export const uiActions = {
  setView: (view: ViewId) => useUiStore.getState().setView(view),
  openInspector: (target: InspectorTarget) => useUiStore.getState().openInspector(target),
  closeInspector: () => useUiStore.getState().closeInspector(),
  toggleSidebar: () => useUiStore.getState().toggleSidebar(),
  setSidebarCollapsed: (collapsed: boolean) => useUiStore.getState().setSidebarCollapsed(collapsed),
  setShortcutsOpen: (open: boolean) => useUiStore.getState().setShortcutsOpen(open),
  toggleLegend: () => useUiStore.getState().toggleLegend(),
  announce: (message: string) => useUiStore.getState().announce(message),
};

export const useView = () => useUiStore((s) => s.view);
export const useInspector = () => useUiStore((s) => s.inspector);
export const useSidebarCollapsed = () => useUiStore((s) => s.sidebarCollapsed);
export const useShortcutsOpen = () => useUiStore((s) => s.shortcutsOpen);
export const useLegendOpen = () => useUiStore((s) => s.legendOpen);
export const useAnnouncementMessage = () => useUiStore((s) => s.announcement);
export const useAnnouncementNonce = () => useUiStore((s) => s.announcementNonce);
