import sharp from 'sharp';

/**
 * Illustrations des véhicules de démonstration, dessinées ici dans le style des
 * maquettes : aucune photo à télécharger, ni droit d'auteur à gérer.
 */
export type Silhouette = 'citadine' | 'berline' | 'suv' | 'pickup' | 'minibus' | 'utilitaire';

interface Forme {
  /** Contour de la carrosserie, sur une grille de 320 × 200. */
  caisse: string;
  vitres: string[];
  roues: [number, number];
  rayon: number;
}

const FORMES: Record<Silhouette, Forme> = {
  citadine: {
    caisse:
      'M52 142 C48 118 56 108 78 104 L106 76 C112 70 120 68 130 68 L196 68 C206 68 214 72 220 80 L240 104 C262 108 270 116 268 142 Z',
    vitres: [
      'M94 102 L114 81 Q117 78 122 78 L152 78 L152 102 Z',
      'M162 78 L194 78 Q202 78 207 85 L219 102 L162 102 Z',
    ],
    roues: [98, 222],
    rayon: 22,
  },
  berline: {
    caisse:
      'M34 142 C30 122 38 112 62 108 L98 104 L126 78 C132 73 138 71 146 71 L190 71 C200 71 206 74 212 80 L236 104 L272 110 C286 113 290 122 286 142 Z',
    vitres: [
      'M112 102 L133 84 Q137 80 144 80 L160 80 L160 102 Z',
      'M169 80 L189 80 Q197 80 202 85 L219 102 L169 102 Z',
    ],
    roues: [88, 236],
    rayon: 22,
  },
  suv: {
    caisse:
      'M40 144 C36 116 42 104 66 100 L96 96 L118 66 C123 60 130 58 138 58 L224 58 C234 58 241 62 245 70 L258 98 C274 102 280 112 278 144 Z',
    vitres: [
      'M110 94 L127 70 Q130 67 136 67 L164 67 L164 94 Z',
      'M173 67 L222 67 Q230 67 234 74 L243 94 L173 94 Z',
    ],
    roues: [92, 228],
    rayon: 26,
  },
  pickup: {
    caisse:
      'M30 144 C27 118 34 106 56 102 L84 98 L106 66 C110 60 117 58 124 58 L174 58 C182 58 187 62 189 70 L195 98 L290 98 C294 98 296 101 296 106 L294 144 Z',
    vitres: [
      'M98 95 L115 70 Q118 67 123 67 L140 67 L140 95 Z',
      'M149 67 L171 67 Q178 67 180 74 L185 95 L149 95 Z',
    ],
    roues: [82, 242],
    rayon: 27,
  },
  minibus: {
    caisse:
      'M28 148 C25 118 30 104 44 96 L66 58 C70 50 77 46 88 46 L272 46 C284 46 290 52 291 64 L294 148 Z',
    vitres: [
      'M58 92 L76 61 Q79 56 86 56 L112 56 L112 92 Z',
      'M122 56 L164 56 L164 92 L122 92 Z',
      'M174 56 L216 56 L216 92 L174 92 Z',
      'M226 56 L268 56 Q277 56 278 65 L280 92 L226 92 Z',
    ],
    roues: [82, 240],
    rayon: 23,
  },
  utilitaire: {
    caisse:
      'M28 148 C25 120 30 108 46 100 L72 64 C77 57 84 54 94 54 L120 54 L120 40 L286 40 C292 40 295 43 295 50 L295 148 Z',
    vitres: ['M62 98 L82 69 Q86 63 93 63 L112 63 L112 98 Z'],
    roues: [84, 242],
    rayon: 23,
  },
};

const ENCRE = '#241E1C';
const VITRE = '#EAF3FF';

const fond = (haut: string, contenu: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="1280" height="800">
    <defs><linearGradient id="f" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${haut}"/><stop offset="1" stop-color="#FFFFFF"/>
    </linearGradient></defs>
    <rect width="320" height="200" fill="url(#f)"/>${contenu}</svg>`;

const sol = '<ellipse cx="160" cy="168" rx="140" ry="7" fill="#241E1C" opacity="0.12"/>';

function profil(silhouette: Silhouette, couleur: string): string {
  const { caisse, vitres, roues, rayon } = FORMES[silhouette];
  const y = 168 - rayon;
  return `${sol}<path d="${caisse}" fill="${couleur}"/>
    ${vitres.map((d) => `<path d="${d}" fill="${VITRE}"/>`).join('')}
    ${roues
      .map(
        (x) => `<circle cx="${x}" cy="${y}" r="${rayon}" fill="${ENCRE}"/>
          <circle cx="${x}" cy="${y}" r="${rayon / 2}" fill="#E8E3DE"/>
          <circle cx="${x}" cy="${y}" r="${rayon / 6}" fill="${ENCRE}"/>`,
      )
      .join('')}`;
}

/** Face avant ou arrière : seuls les feux et la calandre changent. */
function face(couleur: string, avant: boolean): string {
  const feux = avant ? '#FFF4E0' : '#E5484D';
  return `${sol}
    <rect x="84" y="140" width="28" height="28" rx="6" fill="${ENCRE}"/>
    <rect x="208" y="140" width="28" height="28" rx="6" fill="${ENCRE}"/>
    <path d="M76 150 L76 112 C76 102 80 97 90 95 L106 60 C109 54 114 51 121 51 L199 51 C206 51 211 54 214 60 L230 95 C240 97 244 102 244 112 L244 150 Z" fill="${couleur}"/>
    <path d="M106 93 L118 66 Q120 62 125 62 L195 62 Q200 62 202 66 L214 93 Z" fill="${VITRE}"/>
    <rect x="84" y="106" width="30" height="14" rx="6" fill="${feux}"/>
    <rect x="206" y="106" width="30" height="14" rx="6" fill="${feux}"/>
    ${avant ? `<rect x="124" y="106" width="72" height="14" rx="5" fill="${ENCRE}" opacity="0.7"/>` : ''}
    <rect x="132" y="128" width="56" height="14" rx="3" fill="#FFFFFF"/>`;
}

function habitacle(couleur: string): string {
  return `<path d="M0 88 C80 70 240 70 320 88 L320 200 L0 200 Z" fill="${ENCRE}"/>
    <path d="M0 88 C80 70 240 70 320 88 L320 100 C240 82 80 82 0 100 Z" fill="${couleur}"/>
    <rect x="140" y="102" width="66" height="40" rx="6" fill="#2F86F6"/>
    <rect x="148" y="150" width="50" height="8" rx="4" fill="#7A716D"/>
    <circle cx="84" cy="142" r="40" fill="none" stroke="#B3ABA7" stroke-width="9"/>
    <circle cx="84" cy="142" r="12" fill="#B3ABA7"/>
    <path d="M44 142 H72 M96 142 H124 M84 154 V182" stroke="#B3ABA7" stroke-width="8"/>
    <rect x="232" y="112" width="62" height="20" rx="6" fill="#4A423F"/>`;
}

/** Cinq vues, le minimum exigé pour une annonce (US-LOU-02). */
export function dessiner(silhouette: Silhouette, couleur: string): string[] {
  const cote = profil(silhouette, couleur);
  return [
    fond('#D3E8FF', cote),
    fond('#FFE9D6', face(couleur, true)),
    fond('#E7F7F0', `<g transform="translate(320 0) scale(-1 1)">${cote}</g>`),
    fond('#E8E3DE', face(couleur, false)),
    fond('#EAF3FF', habitacle(couleur)),
  ];
}

/** Mêmes tailles et même format que les photos envoyées par les loueurs. */
export async function convertirIllustration(svg: string) {
  const image = (largeur: number) =>
    sharp(Buffer.from(svg)).resize({ width: largeur }).webp({ quality: 80 }).toBuffer();
  return { grande: await image(1280), miniature: await image(480) };
}
