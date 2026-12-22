/**
 * Design tokens relevés dans les maquettes (docs/maquettes/*.html), communs à
 * l'application mobile et au back-office (section 17).
 */
export const couleurs = {
  bleu50: '#EAF3FF',
  bleu100: '#D3E8FF',
  bleu500: '#2F86F6',
  bleu600: '#1E6FE0',
  bleu700: '#1557B0',
  encre900: '#241E1C',
  encre700: '#4A423F',
  encre500: '#7A716D',
  encre300: '#B3ABA7',
  papier: '#FBFAF8',
  carte: '#FFFFFF',
  trait: '#E8E3DE',
  ambre50: '#FFF4E0',
  ambre500: '#F5A623',
  ambre700: '#8F5A06',
  vert50: '#E7F7F0',
  vert500: '#1E9E6B',
  vert700: '#13734D',
  rouge50: '#FDECEC',
  rouge500: '#E5484D',
  rouge700: '#B42328',
} as const;

export const polices = {
  titre: 'Manrope',
  texte: 'Inter',
} as const;

export const espaces = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;

export const rayons = { champ: 12, carte: 16, pastille: 999 } as const;

/** Points de rupture (section 17) : tablette dès 768 px, bureau dès 1024 px. */
export const seuils = { tablette: 768, bureau: 1024 } as const;

/** Taille minimale d'une zone à toucher. */
export const CIBLE_TACTILE = 44;

export const OMBRE = '0 1px 2px rgba(36,30,28,0.04), 0 8px 24px -12px rgba(36,30,28,0.16)';

export * from './logo';
