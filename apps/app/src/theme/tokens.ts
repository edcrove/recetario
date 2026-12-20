import { useColorScheme, Platform } from 'react-native'
import { useThemeContext } from './themeContext'

/**
 * "Cocina cálida" design tokens — the visual identity approved 2026-07-08
 * (mockup: https://claude.ai/code/artifact/78bdcac4-e2bf-4a0a-ac05-343bb2557363).
 *
 * Use `useThemeColors()` in screens so they follow the OS light/dark setting.
 * The `colors` export is the light palette kept for backward compatibility with
 * the screens not yet migrated; new UI should prefer the hook.
 *
 * The display face is a warm serif stack (the mockup used Charter/Georgia as a
 * proxy for Fraunces). Bundling the exact Fraunces binary is tracked separately.
 */
export interface ThemeColors {
  paper: string
  surface: string
  ink: string
  inkSoft: string
  sand: string
  line: string
  terracotta: string
  terracottaInk: string
  terracottaSoft: string
  sage: string
  sageSoft: string
  danger: string
  dangerSoft: string
  /** Amber for cautions (allergens, pending states) and rating stars. */
  warning: string
  warningSoft: string
  warningInk: string
  /** Reserved for allergy warnings (Cocina cálida: red means allergen), nothing else. */
  allergen: string
  allergenSoft: string
  allergenInk: string
}

export const lightColors: ThemeColors = {
  paper: '#F7F2EA',
  surface: '#FFFDF9',
  ink: '#2A2521',
  inkSoft: '#625A52',
  sand: '#E8DCC8',
  line: '#E3D9C9',
  terracotta: '#B93E14',
  terracottaInk: '#FFF6F1',
  terracottaSoft: '#F7E8DF',
  sage: '#566A4C',
  sageSoft: '#E4EAE0',
  danger: '#B3261E',
  dangerSoft: '#F7DCDA',
  warning: '#B7791F',
  warningSoft: '#FBF0D9',
  warningInk: '#5C3D0E',
  allergen: '#B3261E',
  allergenSoft: '#FBE4E1',
  allergenInk: '#6E1712',
}

// Mirrored, not naively inverted: warm charcoal grounds and a brighter
// terracotta/sage so the accents keep AA contrast on the dark ground.
export const darkColors: ThemeColors = {
  paper: '#17130F',
  surface: '#221C16',
  ink: '#EDE6DD',
  inkSoft: '#A89C8F',
  sand: '#33291F',
  line: '#362C21',
  terracotta: '#E0714A',
  terracottaInk: '#2A1108',
  terracottaSoft: '#3B2418',
  sage: '#93AA88',
  sageSoft: '#26301F',
  danger: '#F2B8B5',
  dangerSoft: '#3A1D1B',
  warning: '#E0B25C',
  warningSoft: '#3A2E17',
  warningInk: '#F6E3B8',
  allergen: '#F2B8B5',
  allergenSoft: '#3A1D1B',
  allergenInk: '#F9DEDC',
}

/** Warm serif display stack for recipe/section titles. */
/** Fraunces (bundled, loaded in the root layout) with warm serif fallbacks while it loads. */
export const DISPLAY_FONT = 'Fraunces_600SemiBold'

export const fonts = {
  display: Platform.select({
    web: `${DISPLAY_FONT}, Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif`,
    default: DISPLAY_FONT,
  }),
} as const

/** Backward-compatible light palette for screens not yet migrated to the hook. */
export const colors = lightColors

/**
 * Returns the palette for the active scheme: the ThemeProvider's resolved
 * scheme when mounted (honors the user's Sistema/Claro/Oscuro choice), else
 * the raw OS setting.
 */
export function useThemeColors(): ThemeColors {
  const ctx = useThemeContext()
  const os: 'light' | 'dark' = useColorScheme() === 'dark' ? 'dark' : 'light'
  const scheme = ctx ? ctx.scheme : os
  return scheme === 'dark' ? darkColors : lightColors
}

/**
 * Scales for new and refreshed UI (Cocina cálida design pass). Older screens
 * still use ad-hoc sizes; move them onto these when they are touched.
 */
export const type = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32 } as const
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const
export const radius = { sm: 8, md: 12, pill: 999 } as const
