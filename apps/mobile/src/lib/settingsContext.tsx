import React, { createContext, use, useCallback, useEffect, useState } from "react";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type AppSettings,
} from "./settings";

interface SettingsContextValue {
  readonly settings: AppSettings;
  readonly isLoaded: boolean;
  readonly updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  readonly resetSettings: () => Promise<AppSettings>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { readonly children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void loadSettings().then((loaded) => {
      if (active) {
        setSettings(loaded);
        setIsLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>): Promise<AppSettings> => {
      const next = await saveSettings({ ...settings, ...patch });
      setSettings(next);
      return next;
    },
    [settings],
  );

  const resetSettings = useCallback(async (): Promise<AppSettings> => {
    const next = await saveSettings(DEFAULT_SETTINGS);
    setSettings(next);
    return next;
  }, []);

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

export function useSettings(): SettingsContextValue {
  const value = use(SettingsContext);
  if (!value) {
    throw new Error("useSettings must be used within a SettingsProvider.");
  }
  return value;
}
