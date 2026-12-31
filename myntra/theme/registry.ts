import type { ThemePalette } from "./tokens";
import { lightPalette } from "./palettes/light";
import { darkPalette } from "./palettes/dark";
import { plumPalette } from "./palettes/plum";

export type ThemeId = string;
export type ThemePreference = "system" | ThemeId;

class ThemeRegistryImpl {
  private readonly themes = new Map<ThemeId, ThemePalette>();

  register(palette: ThemePalette): void {
    this.themes.set(palette.id, palette);
  }

  get(id: ThemeId): ThemePalette | undefined {
    return this.themes.get(id);
  }

  resolve(preference: ThemePreference, systemScheme: "light" | "dark" | null | undefined): ThemePalette {
    if (preference === "system") {
      const target = systemScheme === "dark" ? "dark" : "light";
      return this.themes.get(target) || lightPalette;
    }
    return this.themes.get(preference) || lightPalette;
  }

  list(): ThemePalette[] {
    return Array.from(this.themes.values());
  }

  has(id: ThemeId): boolean {
    return this.themes.has(id);
  }
}

export const ThemeRegistry = new ThemeRegistryImpl();

// Register built-in and custom palettes
ThemeRegistry.register(lightPalette);
ThemeRegistry.register(darkPalette);
ThemeRegistry.register(plumPalette);
