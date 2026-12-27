import { couleurs } from '@bougna/ui';
import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

const cercle = <Circle cx="12" cy="12" r="9" />;

export const ETOILE = 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z';

/** Tracés des maquettes, plus quelques-uns dans le même style. */
const traces = {
  voiture: (
    <>
      <Path d="M3 13l2-6h14l2 6" />
      <Rect x="2" y="13" width="20" height="6" rx="1.5" />
      <Circle cx="7" cy="19" r="2" />
      <Circle cx="17" cy="19" r="2" />
    </>
  ),
  recherche: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Path d="M21 21l-4.3-4.3" />
    </>
  ),
  calendrier: (
    <>
      <Rect x="3" y="4" width="18" height="18" rx="2" />
      <Path d="M3 10h18M8 2v4M16 2v4" />
    </>
  ),
  lieu: (
    <>
      <Path d="M12 22s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z" />
      <Circle cx="12" cy="10" r="2.5" />
    </>
  ),
  cible: (
    <>
      <Circle cx="12" cy="12" r="7" />
      <Path d="M12 2v5M12 17v5M2 12h5M17 12h5" />
    </>
  ),
  filtres: <Path d="M4 6h16M7 12h10M10 18h4" />,
  boite: <Path d="M6 5v14M12 5v14M18 5v7M6 12h12" />,
  carburant: (
    <Path d="M4 21V5a2 2 0 012-2h6a2 2 0 012 2v16M3 21h12M7 8h4M14 11h2a2 2 0 012 2v3a1.5 1.5 0 003 0V9l-3-3" />
  ),
  route: <Path d="M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v3" />,
  telephone: (
    <Path d="M6 3h4l2 5-3 2a12 12 0 005 5l2-3 5 2v4a2 2 0 01-2 2A17 17 0 014 5a2 2 0 012-2z" />
  ),
  profil: (
    <>
      <Circle cx="12" cy="8" r="4" />
      <Path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </>
  ),
  valide: (
    <>
      {cercle}
      <Path d="M9 12l2 2 4-4" />
    </>
  ),
  info: (
    <>
      {cercle}
      <Path d="M12 16v-4M12 8h.01" />
    </>
  ),
  attente: (
    <>
      {cercle}
      <Path d="M12 7v5l3 3" />
    </>
  ),
  alerte: <Path d="M12 3l10 18H2zM12 10v5M12 18h.01" />,
  identite: (
    <>
      <Rect x="2" y="5" width="20" height="14" rx="2" />
      <Circle cx="8" cy="11" r="2" />
      <Path d="M5 16c0-2 1.3-3 3-3s3 1 3 3M14 10h5M14 14h4" />
    </>
  ),
  echange: <Path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />,
  sortie: <Path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />,
  corbeille: <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  document: <Path d="M14 2H6v20h12V6zM14 2v4h4M9 13h6M9 17h6" />,
  photo: (
    <>
      <Path d="M4 7h4l2-3h4l2 3h4v13H4z" />
      <Circle cx="12" cy="13" r="3.5" />
    </>
  ),
  image: (
    <>
      <Rect x="3" y="4" width="18" height="16" rx="2" />
      <Circle cx="8.5" cy="9.5" r="1.5" />
      <Path d="M21 16l-5-5-9 9" />
    </>
  ),
  cloche: <Path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />,
  message: <Path d="M3 5h18v14H3zM3 6l9 7 9-7" />,
  bulle: (
    <Path d="M4 4h16a1 1 0 011 1v11a1 1 0 01-1 1h-8l-5 4v-4H4a1 1 0 01-1-1V5a1 1 0 011-1zM8 9h8M8 12.5h5" />
  ),
  envoyer: <Path d="M21 3L10 14M21 3l-7 18-4-7-7-4z" />,
  menu: <Path d="M4 6h16M4 12h16M4 18h16" />,
  statistiques: <Path d="M4 20h16M7 16v-4M12 16V6M17 16v-7" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  telecharger: <Path d="M12 3v12M7 10l5 5 5-5M4 20h16" />,
  revenus: (
    <>
      <Rect x="2" y="6" width="20" height="13" rx="2" />
      <Circle cx="12" cy="12.5" r="2.5" />
      <Path d="M6 12.5h.01M18 12.5h.01" />
    </>
  ),
  demandes: <Path d="M3 13h5l1.5 3h5L16 13h5M3 13l3-8h12l3 8v6H3z" />,
  etoile: <Path d={ETOILE} />,
  suite: <Path d="M9 6l6 6-6 6" />,
  retour: <Path d="M15 6l-6 6 6 6" />,
  oeil: (
    <>
      <Path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
  oeilBarre: <Path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 4l16 16" />,
  coche: <Path d="M5 12l5 5 9-10" />,
  fermer: <Path d="M6 6l12 12M18 6L6 18" />,
} satisfies Record<string, ReactNode>;

export type NomIcone = keyof typeof traces;

/** Décorative : le libellé voisin porte le sens pour les lecteurs d'écran. */
export function Icone({
  nom,
  taille = 22,
  couleur = couleurs.bleu600,
}: {
  nom: NomIcone;
  taille?: number;
  couleur?: string;
}) {
  return (
    <Svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke={couleur}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {traces[nom]}
    </Svg>
  );
}
