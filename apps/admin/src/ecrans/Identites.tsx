'use client';

import type { ReponseDetailKyc, StatutKyc } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDetail, useListe } from '@/api/requetes';
import { useSession } from '@/api/session';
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
import { type ActionKyc, actionsKyc, pieceADecider } from '@/outils/actions';
import { formaterInstant, formaterJour, initiales } from '@/outils/formats';
import { useFiltre } from '@/outils/useFiltre';

const STATUTS = ['EN_ATTENTE', 'VALIDE', 'REJETE', 'SUSPENDU'] as const;

const TONS: Record<StatutKyc, Ton> = {
  NON_SOUMIS: 'gris',
  EN_ATTENTE: 'ambre',
  VALIDE: 'vert',
  REJETE: 'rouge',
  SUSPENDU: 'rouge',
};

/** ADM-01 : identité des loueurs (US-ADM-01). */
export function Identites() {
  const { t } = useTranslation();
  const { filtre, modifier } = useFiltre(STATUTS);
  const liste = useListe('kyc', filtre.statut, filtre.page);
  return (
    <File
      titre={t('kyc.titre')}
      sousTitre={t('kyc.sousTitre')}
      statuts={STATUTS}
      libelle={(statut) => t(`kyc.filtres.${statut}`)}
      vide={t(`kyc.vides.${filtre.statut}`)}
      filtre={filtre}
      modifier={modifier}
      liste={liste}
      identifier={({ utilisateurId }) => utilisateurId}
      ligne={({ prenom, nom, deposeLe, statutKyc }) => (
        <>
          <span className="avatar" aria-hidden>
            {initiales(`${prenom} ${nom}`)}
          </span>
          <span className="ligne-texte">
            <b>
              {prenom} {nom}
            </b>
            {deposeLe && <small>{t('kyc.depose', { date: formaterJour(deposeLe) })}</small>}
          </span>
          {filtre.statut === 'EN_ATTENTE' && statutKyc !== 'EN_ATTENTE' ? (
            <Badge ton="bleu">{t('kyc.renouvellement')}</Badge>
          ) : (
            <Badge ton={TONS[statutKyc]}>{t(`kyc.statuts.${statutKyc}`)}</Badge>
          )}
        </>
      )}
      detail={(id) => <Dossier key={id} id={id} />}
    />
  );
}

function Dossier({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useDetail('kyc', id);
  if (isPending) return <Chargement />;
  if (!data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return <Contenu dossier={data} actualiser={() => void refetch()} />;
}

function Contenu({ dossier, actualiser }: { dossier: ReponseDetailKyc; actualiser: () => void }) {
  const { t } = useTranslation();
  const roles = useSession((etat) => etat.moi)?.roles ?? [];
  const [choix, setChoix] = useState<Proposition | null>(null);
  const { utilisateurId, prenom, nom, email, telephone, statutKyc, documents, historique } =
    dossier;
  const piece = pieceADecider(dossier);
  const actions = actionsKyc(dossier, roles);

  const proposer = (action: ActionKyc): Proposition => {
    const textes = {
      titre: t(`kyc.actions.${action}`),
      texte: t(`kyc.textes.${action}`),
      fait: t(`kyc.faits.${action}`),
    };
    // La pièce que l'agent a sous les yeux : l'API refuse si elle a été remplacée.
    const corps = { documentId: piece?.id };
    switch (action) {
      case 'valider':
        return { ...textes, ton: 'ok', action: 'approve', corps };
      case 'rejeter':
        return { ...textes, ton: 'danger', action: 'reject', corps, motif: 'loueur' };
      case 'suspendre':
        return { ...textes, ton: 'danger', action: 'suspend', motif: 'loueur' };
      case 'retablir':
        return { ...textes, ton: 'ok', action: 'reinstate', motif: 'interne' };
    }
  };

  return (
    <article className="carte dossier">
      <header>
        <h2>
          {prenom} {nom}
        </h2>
        <Badge ton={TONS[statutKyc]}>{t(`kyc.statuts.${statutKyc}`)}</Badge>
      </header>
      {piece && statutKyc !== 'EN_ATTENTE' && (
        <Bandeau ton="bleu">{t('kyc.renouvellementAide')}</Bandeau>
      )}
      {statutKyc === 'SUSPENDU' && !actions.includes('retablir') && (
        <Bandeau ton="ambre">{t('kyc.retablirAide')}</Bandeau>
      )}
      {documents.length === 0 ? (
        <p className="discret">{t('document.aucun')}</p>
      ) : (
        <div className="documents">
          {documents.map((document) => (
            <Document key={document.id} document={document} />
          ))}
          <ActualiserLiens actualiser={actualiser} />
        </div>
      )}
      <Informations
        lignes={[
          [t('kyc.nom'), `${prenom} ${nom}`],
          [t('kyc.telephone'), telephone],
          [t('kyc.email'), email],
        ]}
      />
      {historique.length > 0 && (
        <Section titre={t('kyc.historique')}>
          <ol className="historique">
            {historique.map(({ date, nouveauStatut, auteur, commentaire }) => (
              <li key={`${date}-${nouveauStatut}`}>
                <b>{t(`kyc.statuts.${nouveauStatut as StatutKyc}`)}</b>
                <small>
                  {formaterInstant(date)} · {auteur ?? t('kyc.systeme')}
                </small>
                {commentaire && <p>{commentaire}</p>}
              </li>
            ))}
          </ol>
        </Section>
      )}
      <div className="actions collees">
        {actions.map(proposer).map((proposition) => (
          <button
            key={proposition.action}
            type="button"
            className={`bouton ${proposition.ton}`}
            onClick={() => setChoix(proposition)}
          >
            {proposition.titre}
          </button>
        ))}
      </div>
      {choix && (
        <Decision
          domaine="kyc"
          id={utilisateurId}
          proposition={choix}
          fermer={() => setChoix(null)}
        />
      )}
    </article>
  );
}
