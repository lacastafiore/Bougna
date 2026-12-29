import { describe, expect, it } from 'vitest';
import { modelesNotification } from './modeles';
import { lienNotification } from './liens';
import type { Evenement } from './evenements';

describe('lienNotification', () => {
  const ids = { reservation_id: 'r1', vehicule_id: 'v1', mois_releve: '2026-11' };

  it.each<[Evenement, string | null]>([
    ['RAPPEL_DEPART', '/reservations/r1'],
    ['ETAT_DES_LIEUX_PRET', '/reservations/r1/etat'],
    ['LITIGE_MESSAGE', '/reservations/r1/litige'],
    ['NOUVEAU_MESSAGE', '/reservations/r1?vue=messages'],
    ['ANNONCE_REFUSEE', '/annonces/v1'],
    ['KYC_REJETE', '/profil/identite'],
    ['VERSEMENT_EFFECTUE', '/revenus'],
    ['RELEVE_PRET', '/revenus/?mois=2026-11'],
    ['SANCTION_AVERTISSEMENT', '/'],
    ['ALERTE_FINANCE', null],
  ])('%s ouvre %s', (evenement, lien) => {
    expect(lienNotification(evenement, ids)).toBe(lien);
  });

  it("n'invente pas de lien sans identifiant, et connaît tous les modèles", () => {
    for (const { evenement } of modelesNotification) {
      expect(lienNotification(evenement, ids)).not.toBeUndefined();
    }
    for (const evenement of ['RAPPEL_RETOUR', 'LITIGE_CLOS', 'ANNONCE_PUBLIEE'] as const) {
      expect(lienNotification(evenement, {})).toBeNull();
    }
  });
});
