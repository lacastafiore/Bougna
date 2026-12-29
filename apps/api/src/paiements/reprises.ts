import { ajouterMinutes } from '../domaine/temps';

/** Relance automatique par le système, ou manuelle par l'équipe finance. */
export type ModeReprise = 'automatique' | 'manuelle';

type StatutTransfert = 'DEMANDE' | 'PLANIFIE' | 'BLOQUE' | 'EN_COURS' | 'EFFECTUE' | 'ECHOUE';

/** Opération créée mais jamais lancée : l'API s'est arrêtée entre les deux. */
const OUBLI_MINUTES = 2;
/** Sans réponse du prestataire : on le rappelle avec la même référence. */
const SANS_REPONSE_MINUTES = 5;
/** Attente entre deux relances après un échec (section 11). */
const RELANCE_MINUTES = 10;

/** Remboursements ou versements à lancer ou à relancer. */
export function filtreReprises<S extends 'DEMANDE' | 'PLANIFIE'>(
  initial: S,
  maintenant: Date,
  relancesMax: number,
) {
  const avant = (minutes: number) => ({ lte: ajouterMinutes(maintenant, -minutes) });
  return {
    deletedAt: null,
    OR: [
      { statut: initial, updatedAt: avant(OUBLI_MINUTES) },
      { statut: 'EN_COURS' as const, updatedAt: avant(SANS_REPONSE_MINUTES) },
      {
        statut: 'ECHOUE' as const,
        tentatives: { lte: relancesMax },
        updatedAt: avant(RELANCE_MINUTES),
      },
    ],
  };
}

/** Échecs que le système ne relance plus : seule la finance peut encore agir. */
export const filtreEchecsDefinitifs = (relancesMax: number) => ({
  deletedAt: null,
  statut: 'ECHOUE' as const,
  tentatives: { gt: relancesMax },
});

/** Même règle, relue sous verrou : deux instances ne lancent pas la même opération. */
export function peutReprendre(
  operation: { statut: StatutTransfert; tentatives: number; updatedAt: Date },
  maintenant: Date,
  mode: ModeReprise,
  relancesMax: number,
): boolean {
  const depuis = (minutes: number) => operation.updatedAt <= ajouterMinutes(maintenant, -minutes);
  switch (operation.statut) {
    case 'DEMANDE':
    case 'PLANIFIE':
      return true;
    case 'EN_COURS':
      return depuis(SANS_REPONSE_MINUTES);
    case 'ECHOUE':
      return (
        mode === 'manuelle' || (operation.tentatives <= relancesMax && depuis(RELANCE_MINUTES))
      );
    default:
      return false;
  }
}
