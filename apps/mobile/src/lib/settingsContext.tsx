import React, {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type AppSettings,
} from "./settings";

/**
 * Context value exposing persisted app settings, load state, and serialized mutators.
 */
interface SettingsContextValue {
  readonly settings: AppSettings;
  readonly isLoaded: boolean;
  readonly updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  readonly resetSettings: () => Promise<AppSettings>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

/**
 * Provides persisted `AppSettings` loaded on mount and serialized update/reset
 * actions to descendant screens.
 *
 * @param props - Component props containing child elements to wrap.
 * @returns Context provider element wrapping `children`.
 */
export function SettingsProvider({ children }: { readonly children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const writeQueueRef = useRef<Promise<AppSettings>>(
    Promise.resolve(DEFAULT_SETTINGS),
  );

  useEffect(() => {
    let active = true;
    void loadSettings().then((loaded) => {
      if (active) {
        settingsRef.current = loaded;
        setSettings(loaded);
        setIsLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  /**
   * Serializes settings writes through `writeQueueRef` so rapid sequential
   * updates cannot overwrite each other out of order.
   */
  const enqueuePersist = useCallback(
    (computeNext: (current: AppSettings) => AppSettings): Promise<AppSettings> => {
      const task = writeQueueRef.current
        .catch(() => settingsRef.current)
        .then(async () => {
          const next = await saveSettings(computeNext(settingsRef.current));
          settingsRef.current = next;
          setSettings(next);
          return next;
        });
      writeQueueRef.current = task;
      return task;
    },
    [],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>): Promise<AppSettings> =>
      enqueuePersist((current) => ({ ...current, ...patch })),
    [enqueuePersist],
  );

  const resetSettings = useCallback(
    (): Promise<AppSettings> => enqueuePersist(() => DEFAULT_SETTINGS),
    [enqueuePersist],
  );

  return (
    <SettingsContext.Provider
      value={{
        settings,
        isLoaded,
        updateSettings,
        resetSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

/**
 * Reads the persisted app settings context.
 *
 * @returns Current settings, hydration flag, and async update/reset mutators.
 * @throws `Error` when called outside a `SettingsProvider`.
 */
export function useSettings(): SettingsContextValue {
  const value = use(SettingsContext);
  if (!value) {
    throw new Error("useSettings must be used within a SettingsProvider.");
  }
  return value;
}
