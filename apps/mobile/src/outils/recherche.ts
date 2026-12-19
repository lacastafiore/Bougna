import type { ReponseReferentiels, ReponseResumeReservation } from '@bougna/shared';
import { create } from 'zustand';
import { clientRequetes } from '@/api';
import { CLE_REFERENTIELS, useReferentiels } from '@/api/location';
import { useConfig } from '@/api/requetes';
import { i18n } from '@/i18n';
import type { Criteres, Lieu } from './criteres';
import { periodeParDefaut } from './periode';

/** Ville proposée au premier lancement, comme dans les maquettes. */
const VILLE_PAR_DEFAUT = 'Libreville';

type Choix = Pick<Criteres, 'filtres' | 'tri'> & {
  lieu: Lieu | null;
  periode: Criteres['periode'] | null;
};

/**
 * Recherche en cours, commune à l'accueil, au catalogue et à la fiche. Gardée en
 * mémoire : la position de l'utilisateur ne doit pas finir dans une adresse.
 */
const useChoix = create<Choix>(() => ({
  lieu: null,
  periode: null,
  filtres: {},
  tri: 'pertinence',
}));
export const modifierRecherche = (modif: Partial<Choix>) => useChoix.setState(modif);

/** Critères complétés par les valeurs par défaut ; null pendant le chargement. */
export function useRecherche() {
  const choix = useChoix();
  const config = useConfig();
  const referentiels = useReferentiels();
  const villes = referentiels.data?.villes ?? [];
  const ville = villes.find(({ nom }) => nom === VILLE_PAR_DEFAUT) ?? villes[0];
  const lieu = choix.lieu ?? (ville && { type: 'ville' as const, villeId: ville.id });
  const criteres: Criteres | null =
    lieu && config.data
      ? { ...choix, lieu, periode: choix.periode ?? periodeParDefaut(new Date(), config.data) }
      : null;
  return {
    criteres,
    regles: config.data,
    referentiels: referentiels.data,
    erreur: criteres ? null : (config.error ?? referentiels.error),
    reessayer: () => {
      void config.refetch();
      void referentiels.refetch();
    },
  };
}

/** « Glass, Libreville » ou « Autour de moi (10 km) ». */
export function nommerLieu(lieu: Lieu, villes: ReponseReferentiels['villes'] = []): string {
  if (lieu.type === 'position') return i18n.t('lieu.autourDeMoiRayon', { rayon: lieu.rayon });
  const ville = villes.find(({ id }) => id === lieu.villeId);
  const zone = ville?.zones.find(({ id }) => id === lieu.zoneId);
  return [zone?.nom, ville?.nom].filter(Boolean).join(', ');
}

/** 10.3 : relance la recherche avec le lieu et les dates d'une réservation sans suite. */
export function chercherAutre({ debut, fin, ville }: ReponseResumeReservation): void {
  const villes = clientRequetes.getQueryData<ReponseReferentiels>(CLE_REFERENTIELS)?.villes;
  const connue = villes?.find(({ nom }) => nom === ville);
  modifierRecherche({
    filtres: {},
    ...(connue ? { lieu: { type: 'ville', villeId: connue.id } } : {}),
    // Des dates passées n'auraient aucun résultat.
    ...(Date.parse(debut) > Date.now() ? { periode: { debut, fin } } : {}),
  });
}
