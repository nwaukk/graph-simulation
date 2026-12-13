export type ThemeId = 'classic' | 'light' | 'dark' | 'high-contrast';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  description: string;
  deskBg: string;
  surfaceBg: string;
  surfaceAltBg: string;
  borderColor: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentContrast: string;
  paperBg: string;
  inkColor: string;
  minorGrid: string;
  middleGrid: string;
  majorGrid: string;
  ruledLine: string;
  marginLine: string;
  axisColor: string;
}

export interface CustomAppearanceOverrides {
  paperBg: string | null;
  minorGrid: string | null;
  middleGrid: string | null;
  majorGrid: string | null;
  ruledLine: string | null;
  marginLine: string | null;
  axisColor: string | null;
}

export interface AppearanceSettings {
  themeId: ThemeId;
  fontSizePx: number;
  overrides: CustomAppearanceOverrides;
}

export const THEME_PRESETS: Record<ThemeId, ThemePalette> = {
  classic: {
    id: 'classic',
    name: 'Classic Graph Book',
    description: 'Traditional green metric grid and blue-ruled cream paper',
    deskBg: '#DDE3E0',
    surfaceBg: '#FEFEFC',
    surfaceAltBg: '#F4F7F5',
    borderColor: '#C5D0CB',
    textPrimary: '#1B2A4A',
    textMuted: '#4A5A78',
    accent: '#1F5FBF',
    accentHover: '#174B99',
    accentContrast: '#FFFFFF',
    paperBg: '#FEFEFC',
    inkColor: '#1B2A4A',
    minorGrid: '#B8DCC8',
    middleGrid: '#6BB892',
    majorGrid: '#3F8F6B',
    ruledLine: '#A9C4E8',
    marginLine: '#D9534F',
    axisColor: '#1B2A4A',
  },
  light: {
    id: 'light',
    name: 'Light Neutral',
    description: 'Clean white paper with cool slate grid lines',
    deskBg: '#E7ECF0',
    surfaceBg: '#FFFFFF',
    surfaceAltBg: '#F4F6F8',
    borderColor: '#CBD5E1',
    textPrimary: '#0F172A',
    textMuted: '#475569',
    accent: '#1D4ED8',
    accentHover: '#1E40AF',
    accentContrast: '#FFFFFF',
    paperBg: '#FFFFFF',
    inkColor: '#0F172A',
    minorGrid: '#CBD5E1',
    middleGrid: '#94A3B8',
    majorGrid: '#475569',
    ruledLine: '#93C5FD',
    marginLine: '#DC2626',
    axisColor: '#0F172A',
  },
  dark: {
    id: 'dark',
    name: 'Evening Dark',
    description: 'Low-glare dark desk and slate paper for dim rooms',
    deskBg: '#111827',
    surfaceBg: '#1E293B',
    surfaceAltBg: '#273549',
    borderColor: '#3B4C66',
    textPrimary: '#F1F5F9',
    textMuted: '#CBD5E1',
    accent: '#60A5FA',
    accentHover: '#93C5FD',
    accentContrast: '#0F172A',
    paperBg: '#17202E',
    inkColor: '#E2E8F0',
    minorGrid: '#263B34',
    middleGrid: '#345E4E',
    majorGrid: '#4EA37E',
    ruledLine: '#35537A',
    marginLine: '#E06C68',
    axisColor: '#F8FAFC',
  },
  'high-contrast': {
    id: 'high-contrast',
    name: 'High Contrast',
    description: 'Maximum legibility for low vision and classroom projectors',
    deskBg: '#111111',
    surfaceBg: '#FFFFFF',
    surfaceAltBg: '#F3F4F6',
    borderColor: '#000000',
    textPrimary: '#000000',
    textMuted: '#1F2937',
    accent: '#003EB3',
    accentHover: '#002B80',
    accentContrast: '#FFFFFF',
    paperBg: '#FFFFFF',
    inkColor: '#000000',
    minorGrid: '#9CA3AF',
    middleGrid: '#4B5563',
    majorGrid: '#000000',
    ruledLine: '#1D4ED8',
    marginLine: '#B91C1C',
    axisColor: '#000000',
  },
};

export function createDefaultAppearance(): AppearanceSettings {
  return {
    themeId: 'classic',
    fontSizePx: 16,
    overrides: {
      paperBg: null,
      minorGrid: null,
      middleGrid: null,
      majorGrid: null,
      ruledLine: null,
      marginLine: null,
      axisColor: null,
    },
  };
}

const paletteCache = new WeakMap<AppearanceSettings, ThemePalette>();

export function resolveThemePalette(settings: AppearanceSettings): ThemePalette {
  const cached = paletteCache.get(settings);
  if (cached) return cached;

  const base = THEME_PRESETS[settings.themeId] ?? THEME_PRESETS.classic;
  const o = settings.overrides;
  const resolved: ThemePalette = {
    ...base,
    paperBg: o.paperBg ?? base.paperBg,
    minorGrid: o.minorGrid ?? base.minorGrid,
    middleGrid: o.middleGrid ?? base.middleGrid,
    majorGrid: o.majorGrid ?? base.majorGrid,
    ruledLine: o.ruledLine ?? base.ruledLine,
    marginLine: o.marginLine ?? base.marginLine,
    axisColor: o.axisColor ?? base.axisColor,
  };
  paletteCache.set(settings, resolved);
  return resolved;
}
