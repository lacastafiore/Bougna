import { couleurs } from '@bougna/ui';
import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

const cercle = <Circle cx="12" cy="12" r="9" />;

/** Tracés des maquettes, plus quelques-uns dans le même style. */
const traces = {
  accueil: <Path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10" />,
  voiture: (
    <>
      <Path d="M3 13l2-6h14l2 6" />
      <Rect x="2" y="13" width="20" height="6" rx="1.5" />
      <Circle cx="7" cy="19" r="2" />
      <Circle cx="17" cy="19" r="2" />
    </>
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
