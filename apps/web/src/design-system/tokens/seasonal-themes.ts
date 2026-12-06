/**
 * Seasonal Theme Integration Catalog & Runtime Resolver
 * Source of truth: specs/seasonal-theme-integration-prd.md
 *
 * Layered token model:
 *   Catalog (4 seasons x 5 palettes x 5 stops)
 *     -> Primitive Stop Tokens (--ds-theme-stop-1..5)
 *     -> Gradient Token (--ds-theme-gradient-primary)
 *     -> Semantic Theme Tokens (--ds-theme-surface-*, --ds-theme-accent-decorative)
 */

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type SeasonalColorStops = readonly [string, string, string, string, string];

export interface SeasonalPalette {
  id: string;
  name: string;
  season: Season;
  stops: SeasonalColorStops;
}

export type SeasonMonthRangeConfig = Readonly<Record<Season, readonly number[]>>;

export const DEFAULT_GRADIENT_ANGLE_DEG = 110;
export const DEFAULT_GRADIENT_STOP_POSITIONS = [0, 25, 50, 75, 100] as const;

/**
 * Configurable month-to-season mapping (1-indexed months: 1..12).
 * Spring (Jan-Mar) aligns with Tet / Peach Blossom mood in the spec.
 */
export const DEFAULT_SEASON_MONTH_RANGES: SeasonMonthRangeConfig = {
  spring: [1, 2, 3],
  summer: [4, 5, 6],
  autumn: [7, 8, 9],
  winter: [10, 11, 12],
};

export const SEASONAL_PALETTE_CATALOG: readonly SeasonalPalette[] = [
  // Spring
  {
    id: 'peach-blossom',
    name: 'Peach Blossom',
    season: 'spring',
    stops: ['#FCE4EC', '#F8BBD0', '#F4A6B8', '#F7C6B0', '#FFF0E5'],
  },
  {
    id: 'apricot-bloom',
    name: 'Apricot Bloom',
    season: 'spring',
    stops: ['#FFF8DC', '#FFF0B3', '#FFE08A', '#F8D6A0', '#FCEBD5'],
  },
  {
    id: 'tet-morning',
    name: 'Tet Morning',
    season: 'spring',
    stops: ['#FFF1E6', '#FFD6C2', '#F9B8A8', '#F4A6A0', '#EFC9B8'],
  },
  {
    id: 'sakura-breeze',
    name: 'Sakura Breeze',
    season: 'spring',
    stops: ['#FFF5F7', '#FADCE5', '#F4C5D4', '#E9B8CB', '#E8D7E8'],
  },
  {
    id: 'spring-garden',
    name: 'Spring Garden',
    season: 'spring',
    stops: ['#FCE8E6', '#F8D4C8', '#E8D9B5', '#D6E6C7', '#BFD9C4'],
  },

  // Summer
  {
    id: 'ocean-breeze',
    name: 'Ocean Breeze',
    season: 'summer',
    stops: ['#E0F7FA', '#B2EBF2', '#80DEEA', '#80CBC4', '#C8E6E0'],
  },
  {
    id: 'sunlit-water',
    name: 'Sunlit Water',
    season: 'summer',
    stops: ['#FFF9E6', '#FFF0C2', '#C8E8ED', '#9BD5E2', '#B7E2E0'],
  },
  {
    id: 'tropical-green',
    name: 'Tropical Green',
    season: 'summer',
    stops: ['#F1F8E9', '#DCECCB', '#B7D7A8', '#8FC5A3', '#B8D8C5'],
  },
  {
    id: 'coastal-sky',
    name: 'Coastal Sky',
    season: 'summer',
    stops: ['#F0F8FF', '#D8ECF9', '#B8DCEB', '#A6D6D4', '#D5E9E1'],
  },
  {
    id: 'summer-citrus',
    name: 'Summer Citrus',
    season: 'summer',
    stops: ['#FFFBE6', '#FFF1B8', '#D9E8A8', '#A8D5B0', '#8BCBC0'],
  },

  // Autumn
  {
    id: 'maple-glow',
    name: 'Maple Glow',
    season: 'autumn',
    stops: ['#FFF1E6', '#F9D5B8', '#F2B48C', '#E89A72', '#D98669'],
  },
  {
    id: 'golden-leaves',
    name: 'Golden Leaves',
    season: 'autumn',
    stops: ['#FFF8E7', '#F9E7B2', '#F2D18B', '#E8BD75', '#D9A66B'],
  },
  {
    id: 'autumn-sunset',
    name: 'Autumn Sunset',
    season: 'autumn',
    stops: ['#FCE9DF', '#F6C9B5', '#EBAA98', '#D98D82', '#BE8580'],
  },
  {
    id: 'cinnamon-latte',
    name: 'Cinnamon Latte',
    season: 'autumn',
    stops: ['#F7EEE5', '#E8D5C3', '#D5B79D', '#B99178', '#96745F'],
  },
  {
    id: 'forest-autumn',
    name: 'Forest Autumn',
    season: 'autumn',
    stops: ['#F4F1DF', '#D9D8B5', '#B8B98F', '#9C9F78', '#C5A17D'],
  },

  // Winter
  {
    id: 'snowfall',
    name: 'Snowfall',
    season: 'winter',
    stops: ['#FFFFFF', '#F1F5FA', '#DFEAF4', '#C8D9E9', '#B6CDE0'],
  },
  {
    id: 'frozen-lake',
    name: 'Frozen Lake',
    season: 'winter',
    stops: ['#F0FAFF', '#D8F0F7', '#B8DFEB', '#96C8DD', '#B6D6E5'],
  },
  {
    id: 'winter-sky',
    name: 'Winter Sky',
    season: 'winter',
    stops: ['#F4F5FC', '#DFE3F5', '#C5CDEB', '#AEBBD9', '#BFC9DF'],
  },
  {
    id: 'frosted-forest',
    name: 'Frosted Forest',
    season: 'winter',
    stops: ['#F2F7F5', '#DCE9E5', '#BFD6D0', '#9BBDB9', '#A9C8D2'],
  },
  {
    id: 'blue-hour',
    name: 'Blue Hour',
    season: 'winter',
    stops: ['#E9F0FA', '#CDD9EF', '#AABDDC', '#91A9CD', '#B5B7D8'],
  },
] as const;

export const DEFAULT_SEASON_PALETTE_IDS: Readonly<Record<Season, string>> = {
  spring: 'peach-blossom',
  summer: 'ocean-breeze',
  autumn: 'maple-glow',
  winter: 'snowfall',
};

export function buildSeasonalLinearGradient(
  stops: SeasonalColorStops,
  angleDeg: number = DEFAULT_GRADIENT_ANGLE_DEG
): string {
  const stopParts = stops.map((color, idx) => `${color} ${DEFAULT_GRADIENT_STOP_POSITIONS[idx]}%`);
  return `linear-gradient(${angleDeg}deg, ${stopParts.join(', ')})`;
}

export function getSeasonFromDate(
  date: Date = new Date(),
  monthRanges: SeasonMonthRangeConfig = DEFAULT_SEASON_MONTH_RANGES
): Season {
  const month = date.getMonth() + 1;
  const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
  for (const season of seasons) {
    if (monthRanges[season].includes(month)) {
      return season;
    }
  }
  return 'spring';
}

export function getDefaultPaletteForSeason(season: Season): SeasonalPalette {
  const defaultId = DEFAULT_SEASON_PALETTE_IDS[season];
  return (
    SEASONAL_PALETTE_CATALOG.find((p) => p.id === defaultId) ??
    SEASONAL_PALETTE_CATALOG.find((p) => p.season === season) ??
    SEASONAL_PALETTE_CATALOG[0]
  );
}

export function getPalettesBySeason(season: Season): SeasonalPalette[] {
  return SEASONAL_PALETTE_CATALOG.filter((p) => p.season === season);
}

function readRawUseThemeFlag(): string | undefined {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  if (metaEnv && typeof metaEnv.VITE_USE_THEME === 'string') {
    return metaEnv.VITE_USE_THEME;
  }
  if (typeof globalThis !== 'undefined' && 'process' in globalThis) {
    const proc = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process;
    if (proc?.env && typeof proc.env.VITE_USE_THEME === 'string') {
      return proc.env.VITE_USE_THEME;
    }
  }
  return undefined;
}

/**
 * Static feature flag reader for `usetheme`.
 * Defaults to `true` unless explicitly set to `'false'` or `'0'`.
 */
export function isUseThemeEnabled(override?: boolean): boolean {
  if (typeof override === 'boolean') {
    return override;
  }
  const raw = readRawUseThemeFlag();
  if (raw === undefined) {
    return true;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized !== 'false' && normalized !== '0';
}

export interface SeasonalThemeResolution {
  enabled: boolean;
  season: Season | null;
  palette: SeasonalPalette | null;
  cssVars: Record<string, string>;
}

export interface ResolveSeasonalThemeOptions {
  useTheme?: boolean;
  date?: Date;
  monthRanges?: SeasonMonthRangeConfig;
  paletteId?: string;
}

export function resolveSeasonalTheme(
  options: ResolveSeasonalThemeOptions = {}
): SeasonalThemeResolution {
  const enabled = isUseThemeEnabled(options.useTheme);
  if (!enabled) {
    return {
      enabled: false,
      season: null,
      palette: null,
      cssVars: {},
    };
  }

  const season = getSeasonFromDate(options.date ?? new Date(), options.monthRanges);
  const palette =
    (options.paletteId
      ? SEASONAL_PALETTE_CATALOG.find((p) => p.id === options.paletteId)
      : undefined) ?? getDefaultPaletteForSeason(season);

  const gradientPrimary = buildSeasonalLinearGradient(palette.stops);

  // Soft translucent white veil ensures dark foreground text (--ds-color-text)
  // retains accessible contrast across all 20 seasonal palettes.
  const surfaceHero = `linear-gradient(110deg, rgba(255, 255, 255, 0.42) 0%, rgba(255, 255, 255, 0.32) 100%), ${gradientPrimary}`;
  const surfaceAmbient = `linear-gradient(180deg, rgba(248, 250, 252, 0.72) 0%, rgba(248, 250, 252, 0.96) 520px, #F8FAFC 100%), ${gradientPrimary}`;
  const surfaceFeatured = `linear-gradient(110deg, rgba(255, 255, 255, 0.62) 0%, rgba(255, 255, 255, 0.52) 100%), ${gradientPrimary}`;

  return {
    enabled: true,
    season,
    palette,
    cssVars: {
      '--ds-theme-stop-1': palette.stops[0],
      '--ds-theme-stop-2': palette.stops[1],
      '--ds-theme-stop-3': palette.stops[2],
      '--ds-theme-stop-4': palette.stops[3],
      '--ds-theme-stop-5': palette.stops[4],
      '--ds-theme-gradient-primary': gradientPrimary,
      '--ds-theme-surface-ambient': surfaceAmbient,
      '--ds-theme-surface-hero': surfaceHero,
      '--ds-theme-surface-featured': surfaceFeatured,
      '--ds-theme-accent-decorative': palette.stops[2],
      '--ds-theme-border-decorative': palette.stops[3],
    },
  };
}
