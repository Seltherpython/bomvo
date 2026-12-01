import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemePreference = 'dark' | 'light' | 'system';
export type Quality = 'auto' | 'high' | 'low';
export type VegetationDensity = 'sparse' | 'normal' | 'lush';
export type ProviderModeSetting = 'demo' | 'live';

export interface CameraSettings {
  /** Orbit damping (smooth stopping). */
  damping: boolean;
  /** OrbitControls rotateSpeed, 0.3–1.5. */
  rotateSpeed: number;
  /** OrbitControls zoomSpeed, 0.5–2. */
  zoomSpeed: number;
  /** Eased camera moves when a planet or building is selected. */
  smoothTransitions: boolean;
  /** Slow idle orbit around the current target. */
  idleAutoRotate: boolean;
  /** Follows the OS "reduce motion" preference unless overridden. */
  reduceMotion: 'system' | 'on' | 'off';
}

export interface VisualizationSettings {
  quality: Quality;
  shadows: boolean;
  labels: boolean;
  /** Water waves, tree sway, beacons, smoke, drifting clouds. */
  ambientMotion: boolean;
  vegetation: VegetationDensity;
}

export interface BackendSettings {
  mode: ProviderModeSetting;
  /** Full URL of the HTTP snapshot endpoint (supplied by the integrator). */
  snapshotUrl: string;
  /** Full WebSocket URL of the live event stream. */
  eventsUrl: string;
  /** Optional URL template for replay; `{fromSeq}` is replaced. */
  replayUrl: string;
  /** Optional bearer token for the snapshot request. */
  authToken: string;
  /** Bump to force a reconnect with the same configuration. */
  reconnectNonce: number;
}

export interface SettingsState {
  theme: ThemePreference;
  camera: CameraSettings;
  visualization: VisualizationSettings;
  backend: BackendSettings;
}

export interface SettingsActions {
  setTheme: (theme: ThemePreference) => void;
  setCamera: (patch: Partial<CameraSettings>) => void;
  setVisualization: (patch: Partial<VisualizationSettings>) => void;
  setBackend: (patch: Partial<BackendSettings>) => void;
  reconnect: () => void;
  resetSettings: () => void;
}

export type SettingsStore = SettingsState & SettingsActions;

export const SETTINGS_STORAGE_KEY = 'bomvo.dashboard.settings.v1';

export const defaultSettings: SettingsState = {
  theme: 'dark',
  camera: {
    damping: true,
    rotateSpeed: 0.8,
    zoomSpeed: 1,
    smoothTransitions: true,
    idleAutoRotate: false,
    reduceMotion: 'system',
  },
  visualization: {
    quality: 'auto',
    shadows: true,
    labels: true,
    ambientMotion: true,
    vegetation: 'normal',
  },
  backend: {
    mode: 'demo',
    snapshotUrl: '',
    eventsUrl: '',
    replayUrl: '',
    authToken: '',
    reconnectNonce: 0,
  },
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...defaultSettings,

      setTheme: (theme) => set({ theme }),

      setCamera: (patch) => set((s) => ({ camera: { ...s.camera, ...patch } })),

      setVisualization: (patch) => set((s) => ({ visualization: { ...s.visualization, ...patch } })),

      setBackend: (patch) => set((s) => ({ backend: { ...s.backend, ...patch } })),

      reconnect: () => set((s) => ({ backend: { ...s.backend, reconnectNonce: s.backend.reconnectNonce + 1 } })),

      resetSettings: () =>
        set({
          ...defaultSettings,
          // Keep the user connected to whatever backend they configured.
          backend: { ...defaultSettings.backend, mode: get().backend.mode },
        }),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({
        theme: s.theme,
        camera: s.camera,
        visualization: s.visualization,
        backend: s.backend,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SettingsState>;
        return {
          ...current,
          ...p,
          camera: { ...current.camera, ...(p.camera ?? {}) },
          visualization: { ...current.visualization, ...(p.visualization ?? {}) },
          backend: { ...current.backend, ...(p.backend ?? {}) },
        };
      },
    },
  ),
);

/** Custom hooks — components never select the whole store. */
export const useThemePreference = () => useSettingsStore((s) => s.theme);
export const useCameraSettings = () => useSettingsStore((s) => s.camera);
export const useVisualizationSettings = () => useSettingsStore((s) => s.visualization);
export const useBackendSettings = () => useSettingsStore((s) => s.backend);
/**
 * Stable action object (module-level, never changes identity). Calling an
 * action never requires subscribing to the store.
 */
export const settingsActions = {
  setTheme: (theme: ThemePreference) => useSettingsStore.getState().setTheme(theme),
  setCamera: (patch: Partial<CameraSettings>) => useSettingsStore.getState().setCamera(patch),
  setVisualization: (patch: Partial<VisualizationSettings>) =>
    useSettingsStore.getState().setVisualization(patch),
  setBackend: (patch: Partial<BackendSettings>) => useSettingsStore.getState().setBackend(patch),
  reconnect: () => useSettingsStore.getState().reconnect(),
  resetSettings: () => useSettingsStore.getState().resetSettings(),
};
