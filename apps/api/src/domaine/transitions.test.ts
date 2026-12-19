import { describe, expect, it } from 'vitest';
import {
  TransitionInterdite,
  transitionAutorisee,
  TRANSITIONS_ANNONCE,
  TRANSITIONS_KYC,
  TRANSITIONS_PAIEMENT,
  TRANSITIONS_RESERVATION,
  TRANSITIONS_VERSEMENT,
  verifierTransition,
} from './transitions';

describe('machines à états (section 11)', () => {
  it('suit le parcours nominal des deux modes de réservation', () => {
    const parcours = (...statuts: (keyof typeof TRANSITIONS_RESERVATION)[]) =>
      statuts
        .slice(1)
        .every((s, i) => transitionAutorisee(TRANSITIONS_RESERVATION, statuts[i]!, s));
    expect(parcours('EN_ATTENTE_PAIEMENT', 'CONFIRMEE', 'EN_COURS', 'TERMINEE')).toBe(true);
    expect(parcours('EN_ATTENTE_PAIEMENT', 'EN_ATTENTE_LOUEUR', 'CONFIRMEE')).toBe(true);
    expect(parcours('EN_ATTENTE_PAIEMENT', 'EXPIREE')).toBe(true);
  });
  it.each([
    ['EN_ATTENTE_PAIEMENT', 'EN_COURS'],
    ['EXPIREE', 'CONFIRMEE'],
    ['EN_COURS', 'ANNULEE_CLIENT'],
    ['TERMINEE', 'EN_COURS'],
  ] as const)('réservation : interdit %s → %s', (ancien, nouveau) =>
    expect(transitionAutorisee(TRANSITIONS_RESERVATION, ancien, nouveau)).toBe(false),
  );
  it("publie seulement après modération et permet d'archiver tout sauf une archive", () => {
    expect(transitionAutorisee(TRANSITIONS_ANNONCE, 'BROUILLON', 'PUBLIEE')).toBe(false);
    expect(transitionAutorisee(TRANSITIONS_ANNONCE, 'SUSPENDUE', 'PUBLIEE')).toBe(true);
    for (const [statut, suivants] of Object.entries(TRANSITIONS_ANNONCE)) {
      expect(suivants.includes('ARCHIVEE')).toBe(statut !== 'ARCHIVEE');
    }
  });
  it('permet un nouveau dépôt KYC après un rejet', () => {
    expect(transitionAutorisee(TRANSITIONS_KYC, 'REJETE', 'EN_ATTENTE')).toBe(true);
    expect(transitionAutorisee(TRANSITIONS_KYC, 'NON_SOUMIS', 'VALIDE')).toBe(false);
  });
  it('ne rembourse que des paiements réussis et relance un versement échoué', () => {
    expect(transitionAutorisee(TRANSITIONS_PAIEMENT, 'REUSSI', 'REMBOURSE')).toBe(true);
    expect(transitionAutorisee(TRANSITIONS_PAIEMENT, 'ECHOUE', 'REMBOURSE')).toBe(false);
    expect(transitionAutorisee(TRANSITIONS_VERSEMENT, 'ECHOUE', 'EN_COURS')).toBe(true);
    expect(transitionAutorisee(TRANSITIONS_VERSEMENT, 'EFFECTUE', 'EN_COURS')).toBe(false);
  });
  it('lève une erreur explicite', () => {
    expect(() => verifierTransition(TRANSITIONS_KYC, 'NON_SOUMIS', 'EN_ATTENTE')).not.toThrow();
    expect(() => verifierTransition(TRANSITIONS_KYC, 'VALIDE', 'REJETE')).toThrow(
      TransitionInterdite,
    );
  });
});
