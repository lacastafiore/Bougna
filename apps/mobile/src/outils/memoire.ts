import { type ReponseInscription, schemaReponseInscription } from '@bougna/shared';
import { create } from 'zustand';

/**
 * Gardé en mémoire et non dans l'adresse de la page : un numéro de téléphone
 * ne doit pas finir dans un historique de navigation.
 */
export const useInscription = create<{
  enCours: ReponseInscription | null;
  /** Faux quand on reprend une ancienne inscription : il faut demander un code. */
  codeEnvoye: boolean;
}>(() => ({ enCours: null, codeEnvoye: false }));

export const lireInscription = (valeur: unknown): ReponseInscription | null =>
  schemaReponseInscription.safeParse(valeur).data ?? null;

/** Message bref affiché au-dessus de la page suivante. */
export const useAnnonce = create<{ texte: string | null; succes: boolean }>(() => ({
  texte: null,
  succes: true,
}));
export const annoncer = (texte: string, succes = true) => useAnnonce.setState({ texte, succes });
