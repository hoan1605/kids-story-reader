import type { ThemeColor } from '../types/story';

export interface ThemePalette {
  pageBg: string;
  cardBg: string;
  cardBorder: string;
  badgeBg: string;
  badgeText: string;
  accentBg: string;
  accentHover: string;
  accentText: string;
  highlightBg: string;
  highlightBorder: string;
  highlightRing: string;
  softBg: string;
  gradientHeader: string;
}

export const THEME_PALETTES: Record<ThemeColor, ThemePalette> = {
  amber: {
    pageBg: 'bg-amber-50/70',
    cardBg: 'bg-white',
    cardBorder: 'border-amber-200/80',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
    accentBg: 'bg-amber-500',
    accentHover: 'hover:bg-amber-600',
    accentText: 'text-amber-600',
    highlightBg: 'bg-amber-100/95',
    highlightBorder: 'border-amber-400',
    highlightRing: 'ring-amber-300/60',
    softBg: 'bg-amber-50',
    gradientHeader: 'from-amber-100 via-orange-50 to-yellow-50',
  },
  emerald: {
    pageBg: 'bg-emerald-50/60',
    cardBg: 'bg-white',
    cardBorder: 'border-emerald-200/80',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
    accentBg: 'bg-emerald-500',
    accentHover: 'hover:bg-emerald-600',
    accentText: 'text-emerald-600',
    highlightBg: 'bg-emerald-100/95',
    highlightBorder: 'border-emerald-400',
    highlightRing: 'ring-emerald-300/60',
    softBg: 'bg-emerald-50',
    gradientHeader: 'from-emerald-100 via-teal-50 to-lime-50',
  },
  sky: {
    pageBg: 'bg-sky-50/60',
    cardBg: 'bg-white',
    cardBorder: 'border-sky-200/80',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
    accentBg: 'bg-sky-500',
    accentHover: 'hover:bg-sky-600',
    accentText: 'text-sky-600',
    highlightBg: 'bg-sky-100/95',
    highlightBorder: 'border-sky-400',
    highlightRing: 'ring-sky-300/60',
    softBg: 'bg-sky-50',
    gradientHeader: 'from-sky-100 via-blue-50 to-cyan-50',
  },
  rose: {
    pageBg: 'bg-rose-50/60',
    cardBg: 'bg-white',
    cardBorder: 'border-rose-200/80',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
    accentBg: 'bg-rose-500',
    accentHover: 'hover:bg-rose-600',
    accentText: 'text-rose-600',
    highlightBg: 'bg-rose-100/95',
    highlightBorder: 'border-rose-400',
    highlightRing: 'ring-rose-300/60',
    softBg: 'bg-rose-50',
    gradientHeader: 'from-rose-100 via-pink-50 to-orange-50',
  },
};

export function getPalette(color?: ThemeColor): ThemePalette {
  if (color && color in THEME_PALETTES) {
    return THEME_PALETTES[color];
  }
  return THEME_PALETTES.amber;
}
