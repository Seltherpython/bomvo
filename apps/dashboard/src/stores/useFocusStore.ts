import { create } from 'zustand';

export type Focus =
  | { kind: 'universe' }
  | { kind: 'session'; sessionId: string }
  | { kind: 'task'; taskId: string };

export type HoverTarget = { kind: 'session' | 'task'; id: string } | null;

export interface FocusState {
  focus: Focus;
  /** Increments on every focus request so re-focusing the same object re-triggers the camera. */
  focusNonce: number;
  hovered: HoverTarget;
  /** True while the camera is flying to a focus target. */
  transitioning: boolean;
  /** Incremented whenever the HUD asks the camera to dolly in/out. */
  zoomNonce: number;
  /** <1 zooms in, >1 zooms out. */
  zoomFactor: number;
}

export interface FocusActions {
  focusUniverse: () => void;
  focusSession: (sessionId: string) => void;
  focusTask: (taskId: string) => void;
  reFocus: () => void;
  setHovered: (target: HoverTarget) => void;
  setTransitioning: (value: boolean) => void;
  requestZoom: (factor: number) => void;
}

export type FocusStore = FocusState & FocusActions;

export const useFocusStore = create<FocusStore>()((set, get) => ({
  focus: { kind: 'universe' },
  focusNonce: 0,
  hovered: null,
  transitioning: false,
  zoomNonce: 0,
  zoomFactor: 1,

  focusUniverse: () =>
    set((s) => ({ focus: { kind: 'universe' }, focusNonce: s.focusNonce + 1, transitioning: true })),
  focusSession: (sessionId) =>
    set((s) => ({ focus: { kind: 'session', sessionId }, focusNonce: s.focusNonce + 1, transitioning: true })),
  focusTask: (taskId) =>
    set((s) => ({ focus: { kind: 'task', taskId }, focusNonce: s.focusNonce + 1, transitioning: true })),
  reFocus: () => set((s) => ({ focusNonce: s.focusNonce + 1, transitioning: true })),
  setHovered: (hovered) => {
    if (get().hovered === hovered) return;
    const same =
      get().hovered &&
      hovered &&
      get().hovered?.kind === hovered.kind &&
      get().hovered?.id === hovered.id;
    if (same) return;
    set({ hovered });
  },
  setTransitioning: (transitioning) => {
    if (get().transitioning !== transitioning) set({ transitioning });
  },
  requestZoom: (factor) => set((s) => ({ zoomNonce: s.zoomNonce + 1, zoomFactor: factor })),
}));

export const focusActions = {
  focusUniverse: () => useFocusStore.getState().focusUniverse(),
  focusSession: (id: string) => useFocusStore.getState().focusSession(id),
  focusTask: (id: string) => useFocusStore.getState().focusTask(id),
  reFocus: () => useFocusStore.getState().reFocus(),
  setHovered: (target: HoverTarget) => useFocusStore.getState().setHovered(target),
  setTransitioning: (value: boolean) => useFocusStore.getState().setTransitioning(value),
  requestZoom: (factor: number) => useFocusStore.getState().requestZoom(factor),
};

export const useFocus = () => useFocusStore((s) => s.focus);
export const useFocusNonce = () => useFocusStore((s) => s.focusNonce);
export const useHovered = () => useFocusStore((s) => s.hovered);
export const useTransitioning = () => useFocusStore((s) => s.transitioning);
export const useZoomNonce = () => useFocusStore((s) => s.zoomNonce);
