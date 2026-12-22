import { describe, expect, it } from 'vitest';
import { schemaCreationLitige, schemaSanction } from './litiges';

const motif = 'Véhicule rendu abîmé';

describe('litiges', () => {
  it('demande un motif et une vraie description', () => {
    const valide = { motif: 'DEGAT', description: 'Rayure sur la portière droite' };
    expect(schemaCreationLitige.safeParse(valide).success).toBe(true);
    expect(schemaCreationLitige.safeParse({ ...valide, description: 'rien' }).success).toBe(false);
    expect(schemaCreationLitige.safeParse({ ...valide, motif: 'X' }).success).toBe(false);
  });

  it('ne donne une durée qu’aux suspensions', () => {
    const accepte = (saisie: object) =>
      schemaSanction.safeParse({ partie: 'client', motif, ...saisie }).success;
    expect(accepte({ type: 'SUSPENSION', jours: 30 })).toBe(true);
    expect(accepte({ type: 'SUSPENSION' })).toBe(false);
    expect(accepte({ type: 'SUSPENSION', jours: 0 })).toBe(false);
    expect(accepte({ type: 'EXCLUSION' })).toBe(true);
    expect(accepte({ type: 'AVERTISSEMENT', jours: 3 })).toBe(false);
  });
});
