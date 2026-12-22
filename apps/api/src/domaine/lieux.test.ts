import { describe, expect, it } from 'vitest';
import { lieux, quartiersRenommes } from '../../prisma/lieux';

const noms = lieux.map(({ nom }) => nom);
const simplifier = (nom: string) =>
  nom
    .normalize('NFD')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
const doublons = (liste: string[]) => {
  const simples = liste.map(simplifier);
  return liste.filter((_, i) => simples.indexOf(simples[i]!) !== i);
};

describe('villes et quartiers', () => {
  it('sont uniques, sans tenir compte des accents ni de la casse', () => {
    expect(doublons(noms)).toEqual([]);
    for (const { nom, quartiers } of lieux) {
      expect(doublons(quartiers.map((q) => q.nom)), nom).toEqual([]);
    }
  });

  it('sont au Gabon, et chaque quartier à moins de 25 km de sa ville', () => {
    for (const ville of lieux) {
      expect(ville.latitude, ville.nom).toBeGreaterThan(-4);
      expect(ville.latitude, ville.nom).toBeLessThan(2.4);
      expect(ville.longitude, ville.nom).toBeGreaterThan(8.6);
      expect(ville.longitude, ville.nom).toBeLessThan(14.6);
      for (const { nom, latitude, longitude } of ville.quartiers) {
        expect(latitude === undefined, nom).toBe(longitude === undefined);
        if (latitude === undefined || longitude === undefined) continue;
        // Près de l'équateur, un degré vaut environ 111 km dans les deux sens.
        const km = 111 * Math.hypot(latitude - ville.latitude, longitude - ville.longitude);
        expect(km, `${ville.nom}, ${nom}`).toBeLessThan(25);
      }
    }
  });

  it('localise tous les quartiers du grand Libreville', () => {
    for (const nom of ['Libreville', 'Akanda', 'Owendo', 'Ntoum']) {
      const ville = lieux.find((v) => v.nom === nom)!;
      expect(ville.quartiers.filter((q) => q.latitude === undefined)).toEqual([]);
    }
  });

  it('ne renomme que vers un quartier de la liste, et pas depuis elle', () => {
    for (const { ville, ancien, nouveau } of quartiersRenommes) {
      const quartiers = lieux.find((v) => v.nom === ville)!.quartiers.map((q) => q.nom);
      expect(quartiers).toContain(nouveau);
      expect(quartiers).not.toContain(ancien);
    }
  });
});
