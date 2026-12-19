import { randomInt, randomUUID } from 'node:crypto';
import type { Boite, StatutReservation } from '@bougna/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EcheancesVehiculesService } from '../src/vehicules/echeances-vehicules.service';
import { type Contexte, demarrer, PNG } from './outils';

type Compte = Awaited<ReturnType<Contexte['creerCompte']>>;

const JOUR_MS = 24 * 60 * 60 * 1000;
const DOCUMENTS = ['CARTE_GRISE', 'ASSURANCE', 'VISITE_TECHNIQUE', 'CARTE_EXTINCTEUR'];
const dans = (jours: number) => new Date(Date.now() + jours * JOUR_MS);
const iso = (jours: number) => dans(jours).toISOString();
const photo = (cote = 60) =>
  sharp({ create: { width: cote, height: cote, channels: 3, background: 'navy' } })
    .jpeg()
    .toBuffer();

let c: Contexte;
let moderateur: Compte;
let jpeg: Buffer;
let categorieId: string;
beforeAll(async () => {
  c = await demarrer();
  moderateur = await c.creerCompte('MODERATEUR');
  jpeg = await photo();
  const categorie = await c.prisma.categorie.create({ data: { code: 'SUV', libelle: 'SUV' } });
  categorieId = categorie.id;
});
afterAll(() => c.app.close());

const creerVille = (latitude = 0.41, longitude = 9.44) =>
  c.prisma.ville.create({
    data: {
      nom: `Ville ${randomUUID()}`,
      latitude,
      longitude,
      zones: { create: [{ nom: 'Glass', latitude: 0.3771, longitude: 9.4533 }, { nom: 'Okala' }] },
    },
    include: { zones: { orderBy: { nom: 'asc' } } },
  });

async function creerLoueur() {
  const loueur = await c.creerCompte('LOUEUR');
  await c.prisma.utilisateur.update({
    where: { id: loueur.id },
    data: { statutKyc: 'VALIDE', loueurProfil: { create: {} } },
  });
  return loueur;
}

const saisie = (villeId: string, modif: object = {}) => ({
  categorieId,
  marque: 'Toyota',
  modele: 'RAV4',
  annee: 2022,
  immatriculation: `GA-${randomInt(100_000, 999_999)}-AA`,
  boite: 'AUTOMATIQUE',
  carburant: 'ESSENCE',
  nbPlaces: 5,
  nbPortes: 5,
  climatisation: true,
  caution: 150_000,
  modeReservation: 'INSTANTANEE',
  villeId,
  prixJour: 45_000,
  ...modif,
});

const deposer = (jeton: string, id: string, type: string, dateExpiration = '2035-01-01') =>
  c
    .appeler('post', `/owner/vehicles/${id}/documents`, jeton)
    .field({ type, dateExpiration })
    .attach('fichier', PNG, 'document.png');
const ajouterPhoto = (jeton: string, id: string, contenu = jpeg) =>
  c.appeler('post', `/owner/vehicles/${id}/photos`, jeton).attach('fichier', contenu, 'photo.jpg');
const lire = async (jeton: string, id: string) =>
  (await c.appeler('get', `/owner/vehicles/${id}`, jeton).expect(200)).body;
const agir = (jeton: string, id: string, action: string) =>
  c.appeler('post', `/owner/vehicles/${id}/${action}`, jeton);
const moderer = (id: string, action: string, corps: object = {}, jeton = moderateur.jeton) =>
  c.appeler('post', `/admin/vehicles/${id}/${action}`, jeton).send(corps);
const recus = (email: string, texte: string) =>
  c.messager.messages.filter((m) => m.destinataire === email && m.contenu.includes(texte));

/** Annonce complète, envoyée en modération. */
async function annonceSoumise(modif: object = {}, loueurDonne?: Compte) {
  const loueur = loueurDonne ?? (await creerLoueur());
  const villeId = (modif as { villeId?: string }).villeId ?? (await creerVille()).id;
  const { body } = await c
    .appeler('post', '/owner/vehicles', loueur.jeton)
    .send(saisie(villeId, modif))
    .expect(201);
  const id = body.id as string;
  for (let i = 0; i < 5; i++) await ajouterPhoto(loueur.jeton, id).expect(201);
  const documentIds: string[] = [];
  for (const type of DOCUMENTS) {
    documentIds.push((await deposer(loueur.jeton, id, type).expect(201)).body.id);
  }
  await agir(loueur.jeton, id, 'submit').expect(200);
  return { id, loueur, villeId, documentIds };
}

async function annoncePubliee(modif: object = {}, loueur?: Compte) {
  const annonce = await annonceSoumise(modif, loueur);
  await moderer(annonce.id, 'approve', { documentIds: annonce.documentIds }).expect(204);
  return annonce;
}

/** Publie directement en base, pour les tests de recherche. */
async function publier(villeId: string, modif: object = {}) {
  const { loueurId, prixJour, noteMoyenne, ...reste } = {
    loueurId: '',
    prixJour: 45_000,
    noteMoyenne: null as number | null,
    ...modif,
  };
  const { prixJour: _, ...champs } = saisie(villeId, reste);
  const loueur = loueurId || (await creerLoueur()).id;
  const { id } = await c.prisma.vehicule.create({
    data: {
      latitude: 0.41,
      longitude: 9.44,
      ...champs,
      boite: champs.boite as Boite,
      carburant: 'ESSENCE',
      modeReservation: 'INSTANTANEE',
      statut: 'PUBLIEE',
      loueurId: loueur,
      noteMoyenne,
      tarifs: { create: { type: 'BASE', prixJour } },
    },
  });
  return { id, loueurId: loueur };
}

async function reserver(
  vehiculeId: string,
  loueurId: string,
  [debut, fin]: [number, number],
  statut: StatutReservation = 'CONFIRMEE',
  expireLe?: Date,
) {
  const client = await c.creerCompte('CLIENT');
  return c.prisma.reservation.create({
    data: {
      reference: `BGN-${randomUUID()}`,
      vehiculeId,
      loueurId,
      clientId: client.id,
      dateDebut: dans(debut),
      dateFin: dans(fin),
      finBloquee: new Date(dans(fin).getTime() + 2 * 60 * 60 * 1000),
      lieuPrise: 'Glass',
      lieuRetour: 'Glass',
      nbJours: Math.ceil(fin - debut),
      montantLocation: 100_000,
      montantTotal: 100_000,
      tauxCommission: 15,
      montantCommission: 15_000,
      montantLoueur: 85_000,
      modeReservation: 'INSTANTANEE',
      politiqueAnnulation: [{ delaiMinHeures: 0, remboursementPct: 100 }],
      statut,
      expireLe,
    },
  });
}

const chercher = (params: object, periode: [number, number] = [10, 12]) =>
  c.appeler('get', '/vehicles/search').query({
    debut: iso(periode[0]),
    fin: iso(periode[1]),
    ...params,
  });
const trouves = async (params: object, periode?: [number, number]): Promise<string[]> =>
  (await chercher(params, periode).expect(200)).body.data.map((v: { id: string }) => v.id);

describe('annonce du loueur', () => {
  it('crée un brouillon, avec la position du quartier ou de la ville', async () => {
    const { jeton } = await creerLoueur();
    const ville = await creerVille();
    const [glass, okala] = ville.zones;
    const creer = (modif: object) =>
      c.appeler('post', '/owner/vehicles', jeton).send(saisie(ville.id, modif));
    const { body } = await creer({ zoneId: glass!.id }).expect(201);
    expect(body).toMatchObject({
      statut: 'BROUILLON',
      zone: 'Glass',
      prixJour: 45_000,
      position: { latitude: 0.3771, longitude: 9.4533 },
      aCompleter: { nbPhotosValide: false, documentsManquants: DOCUMENTS },
    });
    const sansPosition = await creer({ zoneId: okala!.id }).expect(201);
    expect(sansPosition.body.position).toEqual({ latitude: 0.41, longitude: 9.44 });
    await agir(jeton, body.id, 'submit').expect(422);

    const autre = await creerVille();
    const refus = await creer({ zoneId: autre.zones[0]!.id, equipementIds: [randomUUID()] });
    expect(refus.status).toBe(422);
    expect(refus.body.details.map((d: { champ: string }) => d.champ)).toEqual([
      'zoneId',
      'equipementIds',
    ]);
  });

  it('reste invisible pour les autres loueurs, et fermée aux clients', async () => {
    const { id, loueur } = await annonceSoumise();
    const autre = await creerLoueur();
    const client = await c.creerCompte('CLIENT');
    await c.appeler('get', `/owner/vehicles/${id}`, autre.jeton).expect(404);
    await c
      .appeler('patch', `/owner/vehicles/${id}`, autre.jeton)
      .send({ prixJour: 1 })
      .expect(404);
    await ajouterPhoto(autre.jeton, id).expect(404);
    await deposer(autre.jeton, id, 'ASSURANCE').expect(404);
    await c.appeler('get', '/owner/vehicles', client.jeton).expect(403);
    const { body } = await c.appeler('get', '/owner/vehicles', loueur.jeton).expect(200);
    expect(body).toMatchObject({ meta: { total: 1 }, data: [{ id, statut: 'EN_MODERATION' }] });
  });

  it('modifie le prix et le lieu, mais fige le véhicule après la soumission', async () => {
    const { id, loueur } = await annonceSoumise();
    const ville = await creerVille(-0.72, 8.78);
    const modifier = (corps: object) =>
      c.appeler('patch', `/owner/vehicles/${id}`, loueur.jeton).send(corps);
    const { body } = await modifier({ prixJour: 50_000, villeId: ville.id }).expect(200);
    expect(body).toMatchObject({
      prixJour: 50_000,
      zoneId: null,
      position: { latitude: -0.72, longitude: 8.78 },
    });
    await modifier({ marque: 'Toyota', description: 'Très propre' }).expect(200);
    expect((await modifier({ immatriculation: 'AB-000-CD' }).expect(409)).body.code).toBe(
      'VEHICULE_FIGE',
    );
    await modifier({}).expect(422);
  });

  it("n'accepte qu'une annonce active par immatriculation", async () => {
    const immatriculation = `GA-${randomInt(100_000, 999_999)}-ZZ`;
    const { id, loueur } = await annonceSoumise({ immatriculation });
    const seconde = annonceSoumise({ immatriculation: immatriculation.replaceAll('-', ' ') });
    await expect(seconde).rejects.toThrow('409');
    await c.appeler('delete', `/owner/vehicles/${id}`, loueur.jeton).expect(204);
    await annonceSoumise({ immatriculation });
  });

  it("n'archive pas un véhicule réservé", async () => {
    const { id, loueur } = await annoncePubliee();
    const reservation = await reserver(id, loueur.id, [5, 7]);
    const archiver = () => c.appeler('delete', `/owner/vehicles/${id}`, loueur.jeton);
    expect((await archiver().expect(409)).body.code).toBe('RESERVATIONS_EN_COURS');
    await c.prisma.reservation.update({
      where: { id: reservation.id },
      data: { statut: 'TERMINEE' },
    });
    await archiver().expect(204);
    await ajouterPhoto(loueur.jeton, id).expect(409);
    await agir(loueur.jeton, id, 'submit').expect(409);
  });
});

describe('photos', () => {
  it('convertit, redimensionne et retire les métadonnées', async () => {
    const { jeton } = await creerLoueur();
    const { id: villeId } = await creerVille();
    const { body } = await c
      .appeler('post', '/owner/vehicles', jeton)
      .send(saisie(villeId))
      .expect(201);
    const originale = await sharp(await photo(2000))
      .withExif({ IFD0: { Copyright: 'secret' } })
      .jpeg()
      .toBuffer();
    const { body: photos } = await ajouterPhoto(jeton, body.id, originale).expect(201);
    expect(photos).toHaveLength(1);
    const fichier = (url: string) =>
      c.stockage.fichiers.get(url.replace('https://photos.test/', ''));
    const grande = await sharp(fichier(photos[0].url)).metadata();
    expect(grande).toMatchObject({ format: 'webp', width: 1600 });
    expect(grande.exif).toBeUndefined();
    expect((await sharp(fichier(photos[0].miniature)).metadata()).width).toBe(480);

    await ajouterPhoto(jeton, body.id, PNG).expect(422);
    await ajouterPhoto(jeton, body.id, Buffer.from('%PDF-1.7')).expect(422);
    const avant = c.stockage.fichiers.size;
    vi.spyOn(c.prisma, '$transaction').mockRejectedValueOnce(new Error('panne simulée'));
    await ajouterPhoto(jeton, body.id).expect(500);
    expect(c.stockage.fichiers.size).toBe(avant);
  });

  it('ordonne, supprime et respecte les bornes de 5 à 10', async () => {
    const { id, loueur } = await annonceSoumise();
    const ids = (await lire(loueur.jeton, id)).photos.map((p: { id: string }) => p.id) as string[];
    const ordonner = (photoIds: string[]) =>
      c.appeler('patch', `/owner/vehicles/${id}/photos`, loueur.jeton).send({ photoIds });
    const supprimer = (photoId: string) =>
      c.appeler('delete', `/owner/vehicles/${id}/photos/${photoId}`, loueur.jeton);
    const inverse = [...ids].reverse();
    const { body } = await ordonner(inverse).expect(200);
    expect(body.map((p: { id: string }) => p.id)).toEqual(inverse);
    expect(body[0].estPrincipale).toBe(true);
    await ordonner(ids.slice(1)).expect(409);

    expect((await supprimer(ids[0]!).expect(409)).body.code).toBe('PHOTOS_INSUFFISANTES');
    // Envois simultanés : le maximum tient quand même.
    const envois = await Promise.all(
      Array.from({ length: 7 }, () => ajouterPhoto(loueur.jeton, id).then((r) => r.status)),
    );
    expect(envois.filter((statut) => statut === 201)).toHaveLength(5);
    expect((await lire(loueur.jeton, id)).photos).toHaveLength(10);
    await supprimer(ids[0]!).expect(204);
    await supprimer(ids[0]!).expect(404);
  });
});

describe('modération', () => {
  it('publie en validant les documents examinés, et prévient le loueur', async () => {
    const { id, loueur, documentIds } = await annonceSoumise();
    await c.appeler('get', `/vehicles/${id}`).expect(404);
    const { body: file } = await c
      .appeler('get', '/admin/vehicles?limit=50', moderateur.jeton)
      .expect(200);
    expect(file.data).toContainEqual(expect.objectContaining({ id, documentsEnAttente: 4 }));
    const detail = await c.appeler('get', `/admin/vehicles/${id}`, moderateur.jeton).expect(200);
    expect(detail.body.loueur).toMatchObject({
      id: loueur.id,
      telephone: loueur.telephone,
      statutKyc: 'VALIDE',
    });

    // Le loueur remplace l'assurance pendant l'examen.
    const { body: nouvelle } = await deposer(loueur.jeton, id, 'ASSURANCE').expect(201);
    const refus = await moderer(id, 'approve', { documentIds }).expect(409);
    expect(refus.body.code).toBe('DOCUMENT_REMPLACE');
    const examines = [documentIds[0], nouvelle.id, documentIds[2], documentIds[3]];
    await moderer(id, 'approve', { documentIds: examines }, loueur.jeton).expect(403);
    await moderer(id, 'approve', { documentIds: examines }).expect(204);
    await moderer(id, 'approve', { documentIds: examines }).expect(409);

    const annonce = await lire(loueur.jeton, id);
    expect(annonce.statut).toBe('PUBLIEE');
    expect(annonce.documents.every((d: { statut: string }) => d.statut === 'VALIDE')).toBe(true);
    expect(recus(loueur.email, 'est acceptée')).toHaveLength(1);
    await c.appeler('get', `/vehicles/${id}`).expect(200);
    const historique = await c.prisma.historiqueStatut.findMany({
      where: { entite: 'VEHICULE', entiteId: id },
      orderBy: { date: 'asc' },
    });
    expect(historique.map((h) => h.nouveauStatut)).toEqual(['EN_MODERATION', 'PUBLIEE']);
  });

  it('refuse avec un motif, puis accepte une annonce corrigée', async () => {
    const { id, loueur, documentIds } = await annonceSoumise();
    await moderer(id, 'reject').expect(422);
    const motif = 'Carte grise floue';
    await moderer(id, `documents/${documentIds[0]}/reject`, { motif }).expect(204);
    const sansCarteGrise = { documentIds: documentIds.slice(1) };
    expect((await moderer(id, 'approve', sansCarteGrise).expect(409)).body.code).toBe(
      'DOCUMENTS_NON_CONFORMES',
    );
    await moderer(id, 'reject', { motif }).expect(204);
    expect(await lire(loueur.jeton, id)).toMatchObject({
      statut: 'REFUSEE',
      motifRefus: motif,
      aCompleter: { documentsManquants: ['CARTE_GRISE'] },
    });
    await agir(loueur.jeton, id, 'submit').expect(422);
    const { body } = await deposer(loueur.jeton, id, 'CARTE_GRISE').expect(201);
    await agir(loueur.jeton, id, 'submit').expect(200);
    await moderer(id, 'approve', { documentIds: [body.id, ...documentIds.slice(1)] }).expect(204);
  });

  it('distingue la pause du loueur de la suspension par Bougna', async () => {
    const { id, loueur } = await annoncePubliee();
    const visible = (statut: number) => c.appeler('get', `/vehicles/${id}`).expect(statut);
    await agir(loueur.jeton, id, 'pause').expect(204);
    await visible(404);
    await moderer(id, 'reinstate', { motif: 'Erreur' }).expect(409);
    await agir(loueur.jeton, id, 'resume').expect(204);
    await visible(200);

    await agir(loueur.jeton, id, 'pause').expect(204);
    await moderer(id, 'suspend', { motif: 'Annonce trompeuse' }).expect(204);
    await moderer(id, 'suspend', { motif: 'Annonce trompeuse' }).expect(409);
    await agir(loueur.jeton, id, 'resume').expect(409);
    await agir(loueur.jeton, id, 'pause').expect(409);
    await agir(loueur.jeton, id, 'submit').expect(409);
    expect(recus(loueur.email, 'Annonce trompeuse')).toHaveLength(1);
    await moderer(id, 'reinstate', { motif: 'Corrigé' }).expect(204);
    await visible(200);
  });

  it('interdit à un agent de traiter sa propre annonce', async () => {
    const loueur = await creerLoueur();
    const { id, documentIds } = await annonceSoumise({}, loueur);
    await c.prisma.utilisateurRole.create({ data: { utilisateurId: loueur.id, role: 'ADMIN' } });
    await moderer(id, 'approve', { documentIds }, loueur.jeton).expect(403);
  });

  it('masque les annonces dès que le loueur est suspendu', async () => {
    const { id, loueur, villeId } = await annoncePubliee();
    expect(await trouves({ villeId })).toEqual([id]);
    await c.prisma.utilisateur.update({
      where: { id: loueur.id },
      data: { statutKyc: 'SUSPENDU' },
    });
    expect(await trouves({ villeId })).toEqual([]);
    await c.appeler('get', `/vehicles/${id}`).expect(404);
  });
});

describe('échéance des documents du véhicule', () => {
  const controler = () => c.app.get(EcheancesVehiculesService).controler();
  const expirerDans = (documentId: string, jours: number) =>
    c.prisma.documentKyc.update({
      where: { id: documentId },
      data: { dateExpiration: dans(jours) },
    });

  it('suspend, puis republie quand le nouveau document est validé', async () => {
    const { id, loueur, villeId, documentIds } = await annoncePubliee();
    await expirerDans(documentIds[1]!, -2);
    await Promise.all([controler(), controler()]);
    expect(await lire(loueur.jeton, id)).toMatchObject({
      statut: 'SUSPENDUE',
      origineSuspension: 'SYSTEME',
      aCompleter: { documentsManquants: ['ASSURANCE'] },
    });
    expect(await trouves({ villeId })).toEqual([]);
    expect(recus(loueur.email, "l'assurance de votre Toyota RAV4 a expiré")).toHaveLength(1);
    await agir(loueur.jeton, id, 'resume').expect(409);

    const { body } = await deposer(loueur.jeton, id, 'ASSURANCE').expect(201);
    await moderer(id, `documents/${body.id}/approve`).expect(204);
    expect((await lire(loueur.jeton, id)).statut).toBe('PUBLIEE');
  });

  it('ne republie pas une annonce en pause dont un document a expiré', async () => {
    const { id, loueur, documentIds } = await annoncePubliee();
    await agir(loueur.jeton, id, 'pause').expect(204);
    await expirerDans(documentIds[2]!, -2);
    await controler();
    expect((await agir(loueur.jeton, id, 'resume').expect(409)).body.code).toBe(
      'DOCUMENTS_NON_CONFORMES',
    );
    const { body } = await deposer(loueur.jeton, id, 'VISITE_TECHNIQUE').expect(201);
    await moderer(id, `documents/${body.id}/approve`).expect(204);
    expect((await lire(loueur.jeton, id)).statut).toBe('SUSPENDUE');
    await agir(loueur.jeton, id, 'resume').expect(204);
  });

  it('alerte une seule fois, et garde le document valable jusqu’à la décision', async () => {
    const { id, loueur, documentIds } = await annoncePubliee();
    await expirerDans(documentIds[3]!, 15);
    await controler();
    await controler();
    expect(recus(loueur.email, 'expire dans 15 jours')).toHaveLength(1);
    const { body } = await deposer(loueur.jeton, id, 'CARTE_EXTINCTEUR').expect(201);
    const { body: file } = await c
      .appeler('get', '/admin/vehicles?limit=50', moderateur.jeton)
      .expect(200);
    expect(file.data).toContainEqual(expect.objectContaining({ id, documentsEnAttente: 1 }));
    await moderer(id, `documents/${body.id}/reject`, { motif: 'Illisible' }).expect(204);
    expect((await lire(loueur.jeton, id)).statut).toBe('PUBLIEE');
  });
});

describe('calendrier', () => {
  it('bloque et débloque des dates, sauf si elles sont réservées', async () => {
    const { id: villeId } = await creerVille();
    const loueur = await creerLoueur();
    const { id } = await publier(villeId, { loueurId: loueur.id });
    await reserver(id, loueur.id, [20, 22]);
    const chemin = `/owner/vehicles/${id}/blocks`;
    const bloquer = (debut: number, fin: number) =>
      c.appeler('post', chemin, loueur.jeton).send({ debut: iso(debut), fin: iso(fin) });

    expect((await bloquer(21, 23).expect(409)).body.code).toBe('PERIODE_RESERVEE');
    await bloquer(-3, -2).expect(422);
    const { body: blocage } = await bloquer(9, 11).expect(201);
    expect(await trouves({ villeId })).toEqual([]);
    const { body } = await c
      .appeler('get', `/owner/vehicles/${id}/calendar`, loueur.jeton)
      .query({ debut: iso(0), fin: iso(31) })
      .expect(200);
    expect(body).toMatchObject({
      reservations: [{ statut: 'CONFIRMEE' }],
      blocages: [{ id: blocage.id, motif: 'BLOCAGE_LOUEUR' }],
    });

    const autre = await creerLoueur();
    await c.appeler('delete', `${chemin}/${blocage.id}`, autre.jeton).expect(404);
    await c.appeler('delete', `${chemin}/${blocage.id}`, loueur.jeton).expect(204);
    await c.appeler('delete', `${chemin}/${blocage.id}`, loueur.jeton).expect(404);
    expect(await trouves({ villeId })).toEqual([id]);
  });
});

describe('recherche', () => {
  it('écarte les véhicules pris, tampon compris, et libère les paiements échus', async () => {
    const { id: villeId } = await creerVille();
    const { id, loueurId } = await publier(villeId);
    const uneHeure = 1 / 24;
    await reserver(id, loueurId, [12, 14]);
    expect(await trouves({ villeId }, [10, 12 - uneHeure])).toEqual([]);
    expect(await trouves({ villeId }, [10, 12 - 3 * uneHeure])).toEqual([id]);
    expect(await trouves({ villeId }, [14 + uneHeure, 16])).toEqual([]);
    expect(await trouves({ villeId }, [14 + 3 * uneHeure, 16])).toEqual([id]);

    await reserver(id, loueurId, [20, 22], 'EN_ATTENTE_PAIEMENT', dans(0.01));
    expect(await trouves({ villeId }, [20, 22])).toEqual([]);
    await c.prisma.reservation.updateMany({
      where: { vehiculeId: id, statut: 'EN_ATTENTE_PAIEMENT' },
      data: { expireLe: dans(-0.01) },
    });
    expect(await trouves({ villeId }, [20, 22])).toEqual([id]);
    await reserver(id, loueurId, [30, 32], 'ANNULEE_CLIENT');
    expect(await trouves({ villeId }, [30, 32])).toEqual([id]);
  });

  it('filtre, trie, pagine et calcule le prix total', async () => {
    const { id: villeId, zones } = await creerVille();
    const eco = await publier(villeId, { prixJour: 22_000, boite: 'MANUELLE', noteMoyenne: 4.4 });
    const suv = await publier(villeId, { prixJour: 45_000, nbPlaces: 7, noteMoyenne: 4.8 });
    const neuf = await publier(villeId, { prixJour: 30_000, zoneId: zones[0]!.id });
    expect(await trouves({ villeId })).toEqual([suv.id, eco.id, neuf.id]);
    expect(await trouves({ villeId, tri: 'prix_asc' })).toEqual([eco.id, neuf.id, suv.id]);
    expect(await trouves({ villeId, tri: 'prix_desc' })).toEqual([suv.id, neuf.id, eco.id]);
    expect(await trouves({ villeId, boite: 'MANUELLE', carburant: 'ESSENCE' })).toEqual([eco.id]);
    expect(await trouves({ villeId, places: 6, categorieId })).toEqual([suv.id]);
    expect(await trouves({ villeId, prixMin: 25_000, prixMax: 45_000 })).toEqual([suv.id, neuf.id]);
    expect(await trouves({ villeId, zoneId: zones[0]!.id })).toEqual([neuf.id]);

    const { body } = await chercher({ villeId, page: 2, limit: 2 }, [10, 12.1]).expect(200);
    expect(body.meta).toEqual({ page: 2, limit: 2, total: 3 });
    expect(body.data).toMatchObject([
      { id: neuf.id, distanceKm: null, nbJours: 3, montantTotal: 90_000, note: null },
    ]);
  });

  it('cherche par rayon sur la position approchée, sans révéler la vraie', async () => {
    const { id: villeId } = await creerVille(-2.5, 11.5);
    // 0,01° de latitude ≈ 1,1 km.
    const proche = await publier(villeId, { latitude: -2.5149, longitude: 11.5 });
    const loin = await publier(villeId, { latitude: -2.6, longitude: 11.5 });
    const autour = (rayon?: number) => trouves({ lat: -2.5, lng: 11.5, ...(rayon && { rayon }) });
    expect(await autour()).toEqual([proche.id]);
    expect(await autour(15)).toEqual([proche.id, loin.id]);
    // Position réelle à 1,65 km, position publique à 1,1 km : seule la seconde compte.
    expect(await autour(1.3)).toEqual([proche.id]);
    const { body } = await chercher({ lat: -2.5, lng: 11.5 }).expect(200);
    expect(body.data[0].distanceKm).toBe(1.1);
  });

  it('refuse les périodes et les lieux invalides', async () => {
    const { id: villeId } = await creerVille();
    const motifs = async (periode: [number, number]) =>
      (await chercher({ villeId }, periode).expect(422)).body.details.motifs;
    expect(await motifs([10, 10.5])).toEqual(['DUREE_TROP_COURTE']);
    expect(await motifs([10, 45])).toEqual(['DUREE_TROP_LONGUE']);
    expect(await motifs([0.05, 2])).toEqual(['PREVENANCE_INSUFFISANTE']);
    await chercher({}).expect(422);
    await chercher({ villeId, limit: 51 }).expect(422);
  });
});

describe('fiche, disponibilités et devis', () => {
  it("ne montre ni l'adresse, ni l'immatriculation, ni la position exacte", async () => {
    const { id: villeId } = await creerVille();
    const { id } = await publier(villeId, {
      latitude: 0.37714,
      longitude: 9.45331,
      adresse: 'Rue secrète',
      immatriculation: 'ZZ-777-ZZ',
    });
    const { body } = await c.appeler('get', `/vehicles/${id}`).expect(200);
    expect(body).toMatchObject({
      ageMin: 21,
      anciennetePermisAns: 2,
      positionApproximative: { latitude: 0.38, longitude: 9.45 },
      loueur: { nom: 'Awa Ndong', professionnel: false, note: null },
    });
    const texte = JSON.stringify(body);
    for (const secret of ['Rue secrète', 'ZZ-777-ZZ', '0.37714', '9.45331', '+241']) {
      expect(texte).not.toContain(secret);
    }
    await c.appeler('get', '/vehicles/pas-un-id').expect(404);
  });

  it('calcule le devis et signale une période prise', async () => {
    const { id: villeId } = await creerVille();
    const { id, loueurId } = await publier(villeId);
    await reserver(id, loueurId, [20, 22]);
    const devis = (debut: number, fin: number) =>
      c.appeler('post', `/vehicles/${id}/quote`).send({ debut: iso(debut), fin: iso(fin) });
    const { body } = await devis(10, 11.1).expect(200);
    expect(body).toMatchObject({
      nbJours: 2,
      montantLocation: 90_000,
      montantOptions: 0,
      montantTotal: 90_000,
      caution: 150_000,
    });
    expect(body.detail).toHaveLength(2);
    expect(body.politiqueAnnulation[0]).toEqual({ delaiMinHeures: 48, remboursementPct: 100 });
    expect(JSON.stringify(body)).not.toContain('ommission');
    expect((await devis(21, 23).expect(409)).body.code).toBe('VEHICULE_INDISPONIBLE');
    await devis(10, 10.2).expect(422);

    const { body: occupees } = await c
      .appeler('get', `/vehicles/${id}/availability`)
      .query({ debut: iso(0), fin: iso(31) })
      .expect(200);
    expect(occupees).toHaveLength(1);
    expect(Object.keys(occupees[0])).toEqual(['debut', 'fin']);
  });

  it('gère la liste des marques, réservée à l’administrateur', async () => {
    const admin = await c.creerCompte('ADMIN');
    const nom = `Essai ${randomInt(1_000_000)}`;
    const marques = (methode: 'get' | 'post' | 'patch', suite = '', jeton = admin.jeton) =>
      c.appeler(methode, `/admin/brands${suite}`, jeton);
    await marques('get', '', moderateur.jeton).expect(403);
    await marques('post').send({ nom: '  ' }).expect(422);

    const { body: marque } = await marques('post')
      .send({ nom: ` ${nom.replace(' ', '   ')} ` })
      .expect(201);
    expect(marque).toMatchObject({ nom, actif: true, nbAnnonces: 0 });
    const { body: refus } = await marques('post').send({ nom: nom.toUpperCase() }).expect(409);
    expect(refus.code).toBe('MARQUE_EXISTANTE');

    // Une annonce n'accepte qu'une marque de la liste.
    const loueur = await creerLoueur();
    const { id: villeId } = await creerVille();
    const creer = (nomSaisi: string) =>
      c
        .appeler('post', '/owner/vehicles', loueur.jeton)
        .send(saisie(villeId, { marque: nomSaisi }));
    const { body: inconnue } = await creer('Toyotta').expect(422);
    expect(inconnue.details).toEqual([
      { champ: 'marque', message: 'Choisissez une marque de la liste' },
    ]);
    const { body: annonce } = await creer(nom).expect(201);

    // La renommer corrige l'annonce ; masquée, elle n'est plus proposée.
    const corrige = `${nom} bis`;
    const { body: modifiee } = await marques('patch', `/${marque.id}`)
      .send({ nom: corrige, actif: false })
      .expect(200);
    expect(modifiee).toMatchObject({ nom: corrige, actif: false, nbAnnonces: 1 });
    expect((await lire(loueur.jeton, annonce.id)).marque).toBe(corrige);
    const { body: references } = await c.appeler('get', '/references').expect(200);
    const noms = references.marques.map((m: { nom: string }) => m.nom);
    expect(noms).toContain('Toyota');
    expect(noms).not.toContain(corrige);
    await creer(corrige).expect(422);
    // L'annonce qui la porte déjà reste modifiable.
    await c
      .appeler('patch', `/owner/vehicles/${annonce.id}`, loueur.jeton)
      .send({ marque: corrige, nbPlaces: 4 })
      .expect(200);
    const { body: liste } = await marques('get').expect(200);
    expect(liste).toContainEqual(modifiee);
    await marques('patch', `/${randomUUID()}`).send({ actif: true }).expect(404);
  });

  it('liste les référentiels sans connexion', async () => {
    const { id } = await creerVille();
    const { body } = await c.appeler('get', '/references').expect(200);
    const ville = body.villes.find((v: { id: string }) => v.id === id);
    expect(ville.zones.map((z: { nom: string }) => z.nom)).toEqual(['Glass', 'Okala']);
    expect(body.categories).toContainEqual({ id: categorieId, code: 'SUV', libelle: 'SUV' });
  });
});
