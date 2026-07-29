import type { ThemePreference } from "../domain/types";

export type ResolvedTheme = "light" | "dark";

export function resolveTheme(
  preference: ThemePreference,
  prefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") return prefersDark ? "dark" : "light";
  return preference;
}

export function applyTheme(preference: ThemePreference): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const update = () => {
    const resolved = resolveTheme(preference, media.matches);
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  };

  update();
  if (preference === "system") {
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }
  return () => undefined;
}
