import { CanalNotification } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { masquerEmail } from '../domaine/masque';
import { raisonDeNePasEnvoyer } from './envois.service';
import { EVENEMENTS, trouverEvenement, variablesModele } from './evenements';
import { modelesNotification } from './modeles';
import { motsInconnus } from './modeles.service';

describe('événements et modèles', () => {
  it('donne à chaque événement ses deux textes, avec des variables connues', () => {
    for (const canal of [CanalNotification.PUSH, CanalNotification.EMAIL]) {
      const codes = modelesNotification.filter((m) => m.canal === canal).map((m) => m.evenement);
      const attendus = Object.keys(EVENEMENTS).filter(
        (code) => canal === 'PUSH' || !trouverEvenement(code)?.pushSeul,
      );
      expect(codes.sort()).toEqual(attendus.sort());
    }
    for (const { evenement, titre, contenu } of modelesNotification) {
      const variables = variablesModele(EVENEMENTS[evenement]);
      expect(motsInconnus(titre + contenu, variables), evenement).toEqual([]);
    }
  });

  it('repère les mots inconnus et les accolades mal fermées', () => {
    expect(motsInconnus('Bonjour {prenom}, {motif}', ['prenom', 'motif'])).toEqual([]);
    expect(motsInconnus('{prénom} {motif', ['prenom', 'motif'])).toEqual(['{prénom}', '{motif']);
    expect(motsInconnus('motif} {{motif}}', ['motif'])).toEqual(['}', '{']);
    expect(motsInconnus('{ prenom } {}', ['prenom'])).toEqual(['{ prenom }', '{}']);
  });

  it('ne confond pas un code inconnu avec une propriété des objets', () => {
    expect(trouverEvenement('toString')).toBeUndefined();
    expect(trouverEvenement('KYC_VALIDE')).toBeDefined();
  });
});

describe('préférences', () => {
  const envoi = (canal: CanalNotification, evenement: string, modif: object = {}) =>
    raisonDeNePasEnvoyer({
      canal,
      evenement,
      adresse: null,
      utilisateur: { acceptePush: false, accepteEmails: false, emailRefuseLe: null, ...modif },
    });

  it('coupe tout le push, mais seulement les emails facultatifs', () => {
    expect(envoi('PUSH', 'RESERVATION_CONFIRMEE')).toContain('Push coupé');
    expect(envoi('EMAIL', 'RAPPEL_DEPART')).toContain('Emails coupés');
    expect(envoi('EMAIL', 'RESERVATION_CONFIRMEE')).toBeNull();
    // Un événement retiré du code depuis : dans le doute, il part.
    expect(envoi('EMAIL', 'ANCIEN_EVENEMENT')).toBeNull();
    expect(envoi('EMAIL', 'RAPPEL_DEPART', { accepteEmails: true })).toBeNull();
    expect(envoi('PUSH', 'RAPPEL_DEPART', { acceptePush: true })).toBeNull();
  });

  it.each(['SANCTION_', 'PAIEMENT_', 'VERSEMENT_', 'ANNULATION_', 'RESERVATION_'])(
    'garde obligatoires les emails %s…',
    (debut) => {
      const codes = Object.entries(EVENEMENTS).filter(([code]) => code.startsWith(debut));
      expect(codes.length).toBeGreaterThan(0);
      for (const [code, { emailObligatoire }] of codes) expect(emailObligatoire, code).toBe(true);
    },
  );
});

it('masque une adresse', () => {
  expect(masquerEmail('awa.ndong@exemple.com')).toBe('a•••@exemple.com');
  expect(masquerEmail('a@exemple.com')).toBe('a•••@exemple.com');
});
