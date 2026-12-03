/**
 * Localization and terminology normalizer for backend-supplied labels.
 *
 * Ensures consistent accented Portuguese across Shop offers, Starter Draft
 * badges, and Reward subtitles without modifying backend API contracts.
 */

const EXACT_PHRASE_MAP: Record<string, string> = {
  'complemento inicial (information)': 'Complemento Inicial · Informação',
  'complemento inicial (manipulation)': 'Complemento Inicial · Manipulação',
  'complemento inicial (protection)': 'Complemento Inicial · Proteção',
  'complemento inicial (interference)': 'Complemento Inicial · Interferência',
  'nucleo_balanca': 'Núcleo da Balança',
  'nucleo_sentinela': 'Núcleo da Sentinela',
  'nucleo_cadinho': 'Núcleo do Cadinho',
  'nucleo_sabotador': 'Núcleo do Sabotador',
  'nucleo_oraculo': 'Núcleo do Oráculo',
  'nucleo_alquimista': 'Núcleo do Alquimista',
  'nucleo_guardiao': 'Núcleo do Guardião',
  'nucleo_veu': 'Núcleo do Véu',
  'arcanista_versatil': 'Arcanista Versátil',
  'sentinel': 'Núcleo da Sentinela',
  'crucible': 'Núcleo do Cadinho',
  'saboteur': 'Núcleo do Sabotador',
  'oracle': 'Núcleo do Oráculo',
  'balance': 'Núcleo da Balança',
};

const TOKEN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\binterference\b/gi, 'Interferência'],
  [/\bmanipulation\b/gi, 'Manipulação'],
  [/\binformation\b/gi, 'Informação'],
  [/\bprotection\b/gi, 'Proteção'],
  [/\badaptacao\b/gi, 'Adaptação'],
  [/\bnucleo\b/gi, 'Núcleo'],
  [/\bbalanca\b/gi, 'Balança'],
  [/\boraculo\b/gi, 'Oráculo'],
  [/\bguardiao\b/gi, 'Guardião'],
  [/\bveu\b/gi, 'Véu'],
];

export function localizeArcaneLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  const exact = EXACT_PHRASE_MAP[trimmed.toLowerCase()];
  if (exact) return exact;

  let normalized = trimmed.includes('_') && !trimmed.includes(' ')
    ? trimmed
        .split('_')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ')
    : trimmed;

  for (const [pattern, replacement] of TOKEN_REPLACEMENTS) {
    normalized = normalized.replace(pattern, replacement);
  }
  return normalized;
}
