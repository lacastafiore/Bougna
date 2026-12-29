import { describe, expect, it } from 'vitest';
import { type Releve, totaux } from './releve';
import { dessinerReleve } from './releve-pdf';

const le = (jour: number) => new Date(Date.UTC(2026, 10, jour, 8));
const location = (numero: number): Releve['locations'][number] => ({
  reference: `BGN-2026-${numero}`,
  vehicule: 'Toyota RAV4',
  debut: le(2),
  fin: le(4),
  annulation: numero % 2 ? null : 'Annulation par le client',
  montant: 100_000,
  commission: 15_000,
  net: 85_000,
});
const releve: Releve = {
  mois: '2026-11',
  loueur: 'Paul Obiang',
  etabliLe: le(30),
  locations: [location(1), location(2)],
  versements: [
    { date: le(5), moyen: 'Airtel Money •••• 45 67', references: ['BGN-2026-1'], montant: 85_000 },
  ],
};
const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length;

describe('relevé mensuel', () => {
  it('additionne les locations et les versements à part', () => {
    expect(totaux(releve)).toEqual({
      montant: 200_000,
      commission: 30_000,
      net: 170_000,
      verse: 85_000,
    });
  });

  it('tient sur une page, et continue sur les suivantes quand il est long', async () => {
    const court = await dessinerReleve(releve);
    expect(court.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pages(court)).toBe(1);
    const locations = Array.from({ length: 60 }, (_, i) => location(i));
    expect(pages(await dessinerReleve({ ...releve, locations, versements: [] }))).toBeGreaterThan(
      1,
    );
  });
});
