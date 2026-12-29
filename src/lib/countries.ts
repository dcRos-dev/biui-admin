// ISO 3166-1 alpha-2 plus the four British nations the backend accepts.
// Names come from the browser (Intl), in the language of the portal.

export const COUNTRIES: readonly string[] = [
  'AR', 'AT', 'AU', 'BE', 'BG', 'BR', 'CA', 'CH', 'CL', 'CN', 'CO', 'CY', 'CZ', 'DE', 'DK', 'EE',
  'ES', 'FI', 'FR', 'GE', 'GR', 'HR', 'HU', 'IE', 'IL', 'IN', 'IS', 'IT', 'JP', 'LB', 'LT', 'LU',
  'LV', 'MA', 'MD', 'ME', 'MK', 'MT', 'MX', 'NL', 'NO', 'NZ', 'PE', 'PL', 'PT', 'RO', 'RS', 'RU',
  'SE', 'SI', 'SK', 'TR', 'UA', 'US', 'UY', 'ZA', 'GB-SCT', 'GB-ENG', 'GB-WLS', 'GB-NIR',
];

/** Where a venue may be registered: the 27 of the EU (default of the backend). */
export const VENUE_COUNTRIES: readonly string[] = [
  'AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT',
  'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK',
];

const BRITISH: Record<string, { it: string; en: string }> = {
  'GB-SCT': { it: 'Scozia', en: 'Scotland' },
  'GB-ENG': { it: 'Inghilterra', en: 'England' },
  'GB-WLS': { it: 'Galles', en: 'Wales' },
  'GB-NIR': { it: 'Irlanda del Nord', en: 'Northern Ireland' },
};

export function countryName(code: string, lang: 'it' | 'en'): string {
  const british = BRITISH[code];
  if (british) return british[lang];
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
