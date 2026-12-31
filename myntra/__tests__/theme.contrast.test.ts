import { ThemeRegistry } from "@/theme/registry";
import type { ThemePalette } from "@/theme/tokens";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Theme Palettes WCAG AA Contrast & Registry", () => {
  const palettes: ThemePalette[] = ThemeRegistry.list();

  test("registers at least light, dark, and third custom theme", () => {
    expect(ThemeRegistry.has("light")).toBe(true);
    expect(ThemeRegistry.has("dark")).toBe(true);
    expect(palettes.length).toBeGreaterThanOrEqual(3);
  });

  test("system preference resolves dynamically without component changes", () => {
    expect(ThemeRegistry.resolve("system", "light").id).toBe("light");
    expect(ThemeRegistry.resolve("system", "dark").id).toBe("dark");
    expect(ThemeRegistry.resolve("plum", "light").id).toBe("plum");
  });

  describe.each(palettes.map((p) => [p.id, p]))("palette %s", (_id, p) => {
    it("meets WCAG AA 4.5:1 for normal body text pairs", () => {
      expect(contrastRatio(p.textPrimary, p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textPrimary, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textSecondary, p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textSecondary, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textMuted, p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textMuted, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textOnPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.primary, p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.primary, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.danger, p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.danger, p.dangerBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.success, p.successBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.warning, p.warningBg)).toBeGreaterThanOrEqual(4.5);
    });

    it("meets WCAG AA 3.0:1 for UI borders and tab icons", () => {
      expect(contrastRatio(p.border, p.background)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(p.border, p.surface)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(p.tabActive, p.tabBarBackground)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(p.tabInactive, p.tabBarBackground)).toBeGreaterThanOrEqual(3.0);
    });
  });
});
