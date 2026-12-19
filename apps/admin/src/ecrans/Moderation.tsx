'use client';

import type {
  OrigineSuspension,
  ReponseDetailModeration,
  ReponseDocument,
  StatutAnnonce,
} from '@bougna/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDetail, useListe, useReferentiels } from '@/api/requetes';
import { Decision, type Proposition } from '@/composants/Decision';
import { ActualiserLiens, Document } from '@/composants/Document';
import {
  Badge,
  Bandeau,
  Chargement,
  EtatErreur,
  Informations,
  Section,
  type Ton,
} from '@/composants/Elements';
import { File } from '@/composants/File';
import {
  type ActionAnnonce,
  actionsAnnonce,
  actionsDocument,
  documentsEnAttente,
} from '@/outils/actions';
import { formaterMontant, formaterNombre } from '@/outils/formats';
import { useFiltre } from '@/outils/useFiltre';

const STATUTS = ['EN_MODERATION', 'PUBLIEE', 'REFUSEE', 'SUSPENDUE'] as const;

const TONS: Record<StatutAnnonce, Ton> = {
  BROUILLON: 'gris',
  EN_MODERATION: 'ambre',
  PUBLIEE: 'vert',
  REFUSEE: 'rouge',
  SUSPENDUE: 'rouge',
  ARCHIVEE: 'gris',
};

interface EtatAnnonce {
  statut: StatutAnnonce;
  origineSuspension: OrigineSuspension | null;
}

/** « Suspendue » couvre trois cas : pause du loueur, document expiré, décision de Bougna. */
function BadgeAnnonce({ statut, origineSuspension }: EtatAnnonce) {
  const { t } = useTranslation();
  return (
    <Badge ton={origineSuspension === 'LOUEUR' ? 'gris' : TONS[statut]}>
      {origineSuspension
        ? t(`annonce.origines.${origineSuspension}`)
        : t(`annonce.statuts.${statut}`)}
    </Badge>
  );
}

/** ADM-02 : modération des annonces (US-ADM-02). */
export function Moderation() {
  const { t } = useTranslation();
  const { filtre, modifier } = useFiltre(STATUTS);
  const liste = useListe('vehicles', filtre.statut, filtre.page);
  return (
    <File
      titre={t('annonce.titre')}
      sousTitre={t('annonce.sousTitre')}
      statuts={STATUTS}
      libelle={(statut) => t(`annonce.filtres.${statut}`)}
      vide={t(`annonce.vides.${filtre.statut}`)}
      filtre={filtre}
      modifier={modifier}
      liste={liste}
      identifier={({ id }) => id}
      ligne={({ miniature, marque, modele, loueur, ville, documentsEnAttente, ...etat }) => (
        <>
          {miniature ? (
            <img className="vignette" src={miniature} alt="" loading="lazy" />
          ) : (
            <span className="vignette" />
          )}
          <span className="ligne-texte">
            <b>
              {marque} {modele}
            </b>
            <small>
              {loueur.nom} · {ville}
            </small>
            {documentsEnAttente > 0 && (
              <small>{t('annonce.documentsAVerifier', { nombre: documentsEnAttente })}</small>
            )}
          </span>
          <BadgeAnnonce statut={etat.statut} origineSuspension={etat.origineSuspension} />
        </>
      )}
      detail={(id) => <Dossier key={id} id={id} />}
    />
  );
}

function Dossier({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useDetail('vehicles', id);
  if (isPending) return <Chargement />;
  if (!data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return <Contenu annonce={data} actualiser={() => void refetch()} />;
}

interface PropsContenu {
  annonce: ReponseDetailModeration;
  actualiser: () => void;
}

function Contenu({ annonce, actualiser }: PropsContenu) {
  const { t } = useTranslation();
  const [choix, setChoix] = useState<Proposition | null>(null);
  const { id, loueur, photos, documents, aCompleter, motifRefus } = annonce;
  // L'API refuserait de publier une annonce dont un document manque, est rejeté ou expiré.
  const manquants = annonce.statut === 'EN_MODERATION' ? aCompleter.documentsManquants : [];

  const proposer = (action: ActionAnnonce): Proposition => {
    const textes = {
      titre: t(`annonce.actions.${action}`),
      texte: t(`annonce.textes.${action}`),
      fait: t(`annonce.faits.${action}`),
    };
    switch (action) {
      case 'publier':
        return {
          ...textes,
          ton: 'ok',
          action: 'approve',
          // Ceux que l'agent a sous les yeux : l'API refuse si l'un a été remplacé.
          corps: { documentIds: documentsEnAttente(annonce).map((document) => document.id) },
        };
      case 'refuser':
        return { ...textes, ton: 'danger', action: 'reject', motif: 'loueur' };
      case 'suspendre':
        return { ...textes, ton: 'danger', action: 'suspend', motif: 'loueur' };
      case 'retablir':
        return { ...textes, ton: 'ok', action: 'reinstate', motif: 'interne' };
    }
  };

  const proposerDocument = (document: ReponseDocument, valider: boolean): Proposition => {
    const action = valider ? 'validerDocument' : 'rejeterDocument';
    return {
      titre: t(valider ? 'document.valider' : 'document.rejeter'),
      texte: `${t(`document.types.${document.type}`)} : ${t(`annonce.textes.${action}`)}`,
      fait: t(`annonce.faits.${action}`),
      ton: valider ? 'ok' : 'danger',
      action: `documents/${document.id}/${valider ? 'approve' : 'reject'}`,
      motif: valider ? undefined : 'loueur',
    };
  };

  const boutons = (propositions: Proposition[]) =>
    propositions.map((proposition) => (
      <button
        key={proposition.action}
        type="button"
        className={`bouton ${proposition.ton}`}
        disabled={proposition.action === 'approve' && manquants.length > 0}
        onClick={() => setChoix(proposition)}
      >
        {proposition.titre}
      </button>
    ));

  return (
    <article className="carte dossier">
      <header>
        <h2>
          {annonce.marque} {annonce.modele}
        </h2>
        <BadgeAnnonce {...annonce} />
      </header>
      {motifRefus && <Bandeau ton="ambre">{t('annonce.motif', { motif: motifRefus })}</Bandeau>}
      {loueur.statutKyc !== 'VALIDE' && (
        <Bandeau ton="ambre">
          {t('annonce.loueurNonValide', { statut: t(`kyc.statuts.${loueur.statutKyc}`) })}{' '}
          <Link href={`/identites?dossier=${loueur.id}`}>{t('annonce.voirIdentite')}</Link>
        </Bandeau>
      )}
      {manquants.length > 0 && (
        <Bandeau ton="rouge">
          {t('annonce.bloquants', {
            documents: manquants.map((type) => t(`document.types.${type}`)).join(', '),
          })}
        </Bandeau>
      )}
      <Section titre={t('annonce.photos', { nombre: photos.length })}>
        {!aCompleter.nbPhotosValide && (
          <Bandeau ton="ambre">{t('annonce.photosInvalides')}</Bandeau>
        )}
        <div className="photos">
          {photos.map((photo, i) => (
            <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer">
              <img src={photo.miniature} alt={t('annonce.photo', { numero: i + 1 })} />
            </a>
          ))}
        </div>
      </Section>
      <Section titre={t('annonce.documents')}>
        {documents.length === 0 ? (
          <p className="discret">{t('document.aucun')}</p>
        ) : (
          <div className="documents">
            {documents.map((document) => (
              <Document key={document.id} document={document}>
                <div className="actions">
                  {boutons(
                    actionsDocument(annonce, document).map((action) =>
                      proposerDocument(document, action === 'valider'),
                    ),
                  )}
                </div>
              </Document>
            ))}
            <ActualiserLiens actualiser={actualiser} />
          </div>
        )}
      </Section>
      <Caracteristiques annonce={annonce} />
      <div className="actions collees">{boutons(actionsAnnonce(annonce).map(proposer))}</div>
      {choix && (
        <Decision domaine="vehicles" id={id} proposition={choix} fermer={() => setChoix(null)} />
      )}
    </article>
  );
}

function Caracteristiques({ annonce }: { annonce: ReponseDetailModeration }) {
  const { t } = useTranslation();
  const { data: referentiels } = useReferentiels();
  const { kilometrageInclusJour: km, prixKmSupp, zone, ville, ageMin, loueur } = annonce;
  const equipements = referentiels?.equipements
    .filter(({ id }) => annonce.equipementIds.includes(id))
    .map(({ libelle }) => libelle)
    .join(', ');
  const absent = t('annonce.nonRenseigne');
  return (
    <>
      <Section titre={t('annonce.caracteristiques')}>
        <Informations
          lignes={[
            [t('annonce.loueur'), `${loueur.nom} · ${loueur.telephone}`],
            [t('annonce.immatriculation'), annonce.immatriculation],
            [t('annonce.annee'), annonce.annee],
            [t('annonce.categorie'), annonce.categorie],
            [t('annonce.boite'), t(`annonce.boites.${annonce.boite}`)],
            [t('annonce.carburant'), t(`annonce.carburants.${annonce.carburant}`)],
            [
              t('annonce.capacite'),
              t('annonce.capaciteTexte', { places: annonce.nbPlaces, portes: annonce.nbPortes }),
            ],
            [t('annonce.climatisation'), t(annonce.climatisation ? 'commun.oui' : 'commun.non')],
            [t('annonce.equipements'), equipements === '' ? t('annonce.aucun') : equipements],
            [t('annonce.lieu'), zone ? `${zone}, ${ville}` : ville],
            [t('annonce.adresse'), annonce.adresse ?? absent],
          ]}
        />
      </Section>
      <Section titre={t('annonce.conditions')}>
        <Informations
          lignes={[
            [t('annonce.prix'), formaterMontant(annonce.prixJour)],
            [t('annonce.caution'), formaterMontant(annonce.caution)],
            [
              t('annonce.kilometrage'),
              km === null
                ? t('annonce.illimite')
                : t('annonce.kilometrageJour', { nombre: formaterNombre(km) }),
            ],
            [t('annonce.kmSupp'), prixKmSupp === null ? absent : formaterMontant(prixKmSupp)],
            [t('annonce.ageMin'), ageMin === null ? absent : t('annonce.ans', { nombre: ageMin })],
            [t('annonce.reservation'), t(`annonce.modes.${annonce.modeReservation}`)],
          ]}
        />
      </Section>
      <Section titre={t('annonce.description')}>
        <p className="description">{annonce.description || t('annonce.sansDescription')}</p>
      </Section>
    </>
  );
}
