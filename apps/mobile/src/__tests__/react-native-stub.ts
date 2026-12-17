export const Platform = {
  OS: "ios",
  select: <T>(options: { ios?: T; android?: T; default?: T }): T | undefined =>
    options.ios ?? options.default,
};

export const NativeModules: Record<string, unknown> = {};

export const TurboModuleRegistry = {
  get: () => null,
  getEnforcing: () => ({}),
};

export function useColorScheme(): "light" | "dark" {
  return "light";
}

export const View = "View";
export const Text = "Text";
