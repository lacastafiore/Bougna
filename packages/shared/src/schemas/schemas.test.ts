import { describe, expect, it } from 'vitest';
import {
  schemaBlocage,
  schemaConnexion,
  schemaCreationReservation,
  schemaCreationVehicule,
  schemaDepotDocument,
  schemaInitiationPaiement,
  schemaInscription,
  schemaModificationVehicule,
  schemaMontant,
  schemaMoyenEncaissement,
  schemaPagination,
  schemaPolitiqueAnnulation,
  schemaModificationProfil,
  schemaRecherche,
  schemaTelephone,
} from '../index';

const ID = '01a28a4f-2700-749e-9bf3-14b84c115b0c';
const PERIODE = { debut: '2027-01-10T10:00:00+01:00', fin: '2027-01-12T10:00:00+01:00' };

describe('téléphone gabonais', () => {
  it.each(['077 00 00 01', '+241 77 00 00 01', '24177000001', '0024177000001', '077-00-00-01'])(
    'normalise %s en E.164',
    (saisie) => expect(schemaTelephone.parse(saisie)).toBe('+24177000001'),
  );
  it.each(['', '77000001', '+33612345678', '07700000', 'abc'])('refuse « %s »', (saisie) =>
    expect(schemaTelephone.safeParse(saisie).success).toBe(false),
  );
});

describe('montant et pagination', () => {
  it('refuse les décimales et les montants négatifs', () => {
    expect(schemaMontant.safeParse(45_000).success).toBe(true);
    expect(schemaMontant.safeParse(45_000.5).success).toBe(false);
    expect(schemaMontant.safeParse(-1).success).toBe(false);
  });
  it('applique les valeurs par défaut et le maximum de 50', () => {
    expect(schemaPagination.parse({})).toEqual({ page: 1, limit: 20 });
    expect(schemaPagination.parse({ page: '2', limit: '50' })).toEqual({ page: 2, limit: 50 });
    expect(schemaPagination.safeParse({ limit: '51' }).success).toBe(false);
  });
});

describe('comptes', () => {
  const inscription = {
    prenom: 'Awa',
    nom: 'Ndong',
    telephone: '077000001',
    email: ' Awa@Exemple.GA ',
    motDePasse: 'motdepasse',
    profil: 'CLIENT',
    cguAcceptees: true,
    cguVersion: '1.0',
  };
  it("normalise l'email et le téléphone à l'inscription", () => {
    expect(schemaInscription.parse(inscription)).toMatchObject({
      email: 'awa@exemple.ga',
      telephone: '+24177000001',
    });
  });
  it("interdit de s'inscrire comme administrateur ou sans accepter les CGU", () => {
    expect(schemaInscription.safeParse({ ...inscription, profil: 'ADMIN' }).success).toBe(false);
    expect(schemaInscription.safeParse({ ...inscription, cguAcceptees: false }).success).toBe(
      false,
    );
  });
  it('accepte un email ou un téléphone à la connexion', () => {
    const lire = (identifiant: string) =>
      schemaConnexion.parse({ identifiant, motDePasse: 'x' }).identifiant;
    expect(lire('Client@Bougna.test')).toBe('client@bougna.test');
    expect(lire('077 00 00 01')).toBe('+24177000001');
    expect(schemaConnexion.safeParse({ identifiant: 'awa', motDePasse: 'x' }).success).toBe(false);
  });
  it('refuse une modification de profil vide', () => {
    expect(schemaModificationProfil.safeParse({ datePermis: '2014-09-01' }).success).toBe(true);
    expect(schemaModificationProfil.safeParse({}).success).toBe(false);
    expect(schemaModificationProfil.safeParse({ email: 'a@b.ga' }).success).toBe(false);
  });
  it('rattache chaque document à la bonne entité et exige son expiration', () => {
    const valide = (d: object) => schemaDepotDocument.safeParse(d).success;
    const dateExpiration = '2030-06-30';
    expect(valide({ type: 'PIECE_IDENTITE', dateExpiration })).toBe(true);
    expect(valide({ type: 'PIECE_IDENTITE' })).toBe(false);
    expect(valide({ type: 'PIECE_IDENTITE', dateExpiration, vehiculeId: ID })).toBe(false);
    expect(valide({ type: 'PERMIS_CONDUIRE' })).toBe(true);
    expect(valide({ type: 'CARTE_GRISE', vehiculeId: ID })).toBe(true);
    expect(valide({ type: 'CARTE_GRISE' })).toBe(false);
    expect(valide({ type: 'ASSURANCE', vehiculeId: ID })).toBe(false);
    expect(valide({ type: 'ASSURANCE', vehiculeId: ID, dateExpiration: '2027-06-30' })).toBe(true);
  });
});

describe('véhicules', () => {
  const vehicule = {
    categorieId: ID,
    marque: 'Toyota',
    modele: 'RAV4',
    annee: 2022,
    immatriculation: ' ab-123-cd ',
    boite: 'AUTOMATIQUE',
    carburant: 'ESSENCE',
    nbPlaces: 5,
    nbPortes: 5,
    climatisation: true,
    caution: 150_000,
    modeReservation: 'INSTANTANEE',
    villeId: ID,
    position: { latitude: 0.4087, longitude: 9.4419 },
    prixJour: 45_000,
  };
  it('normalise une annonce valide', () => {
    expect(schemaCreationVehicule.parse(vehicule)).toMatchObject({
      immatriculation: 'AB-123-CD',
      equipementIds: [],
    });
  });
  it('refuse un tarif nul ou une année future', () => {
    expect(schemaCreationVehicule.safeParse({ ...vehicule, prixJour: 0 }).success).toBe(false);
    expect(schemaCreationVehicule.safeParse({ ...vehicule, annee: 2999 }).success).toBe(false);
  });
  it("une modification partielle n'efface pas les équipements", () => {
    expect(schemaModificationVehicule.parse({ caution: 0 })).toEqual({ caution: 0 });
  });
  it("refuse un blocage à l'envers", () => {
    expect(schemaBlocage.parse(PERIODE).motif).toBe('BLOCAGE_LOUEUR');
    expect(schemaBlocage.safeParse({ debut: PERIODE.fin, fin: PERIODE.debut }).success).toBe(false);
  });
});

describe('recherche', () => {
  const valide = (r: object) => schemaRecherche.safeParse({ ...PERIODE, ...r }).success;
  it('convertit les paramètres texte et les dates en UTC', () => {
    const r = schemaRecherche.parse({ ...PERIODE, villeId: ID, places: '5' });
    expect(r.debut.toISOString()).toBe('2027-01-10T09:00:00.000Z');
    expect(r).toMatchObject({ places: 5, tri: 'pertinence', page: 1 });
  });
  it('demande une ville ou une position complète, pas les deux', () => {
    expect(valide({ villeId: ID })).toBe(true);
    expect(valide({ lat: '0.4', lng: '9.4', rayon: '10' })).toBe(true);
    expect(valide({})).toBe(false);
    expect(valide({ lat: '0.4' })).toBe(false);
    expect(valide({ villeId: ID, lat: '0.4', lng: '9.4' })).toBe(false);
  });
  it('refuse une fourchette de prix inversée', () => {
    expect(valide({ villeId: ID, prixMin: '50000', prixMax: '20000' })).toBe(false);
  });
});

describe('réservation et paiement', () => {
  const reservation = {
    vehiculeId: ID,
    ...PERIODE,
    lieuPrise: 'Aéroport',
    lieuRetour: 'Aéroport',
    conditionsAnnulationAcceptees: true,
  };
  const paiement = { reservationId: ID, moyen: 'AIRTEL_MONEY', telephone: '077000001' };
  it('accepte une demande valide', () => {
    expect(schemaCreationReservation.safeParse(reservation).success).toBe(true);
    expect(schemaInitiationPaiement.safeParse(paiement).success).toBe(true);
  });
  it('rejette tout montant envoyé par le client (10.2)', () => {
    expect(schemaCreationReservation.safeParse({ ...reservation, montantTotal: 1 }).success).toBe(
      false,
    );
    expect(schemaInitiationPaiement.safeParse({ ...paiement, montant: 1 }).success).toBe(false);
  });
  it("valide le numéro selon le moyen d'encaissement", () => {
    const lire = (type: string, numero: string) =>
      schemaMoyenEncaissement.safeParse({ type, titulaire: 'Jean Ndong', numero });
    expect(lire('AIRTEL', '077000001').data?.numero).toBe('+24177000001');
    expect(lire('AIRTEL', 'GA21 4002 1010 0320').success).toBe(false);
    expect(lire('BANQUE', 'ga21 4002 1010 0320').data?.numero).toBe('GA21400210100320');
  });
});

describe("politique d'annulation", () => {
  const palier = (delaiMinHeures: number, remboursementPct: number) => ({
    delaiMinHeures,
    remboursementPct,
  });
  it('exige des paliers décroissants terminés par 0 h', () => {
    const valide = (p: object[]) => schemaPolitiqueAnnulation.safeParse(p).success;
    expect(valide([palier(48, 100), palier(24, 50), palier(0, 0)])).toBe(true);
    expect(valide([palier(24, 50), palier(48, 100), palier(0, 0)])).toBe(false);
    expect(valide([palier(48, 100)])).toBe(false);
    expect(valide([palier(0, 120)])).toBe(false);
    expect(valide([])).toBe(false);
  });
});
