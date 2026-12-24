'use client';

import type { ReponseAvisAdmin, StatutAvis } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDetail, useListe } from '@/api/requetes';
import { Decision, type Proposition } from '@/composants/Decision';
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
import { type ActionAvis, actionsAvis } from '@/outils/actions';
import { formaterInstant } from '@/outils/formats';
import { useFiltre } from '@/outils/useFiltre';

const STATUTS = ['EN_ATTENTE', 'PUBLIE', 'REJETE'] as const satisfies StatutAvis[];
const TONS: Record<StatutAvis, Ton> = { EN_ATTENTE: 'ambre', PUBLIE: 'vert', REJETE: 'rouge' };
const OBJETS = ['commentaire', 'reponse'] as const;
type Objet = (typeof OBJETS)[number];

/** Commentaires et réponses à relire avant publication. Les notes ne se jugent pas. */
export function Avis() {
  const { t } = useTranslation();
  const { filtre, modifier } = useFiltre(STATUTS);
  const liste = useListe('reviews', filtre.statut, filtre.page);
  return (
    <File
      titre={t('avis.titre')}
      sousTitre={t('avis.sousTitre')}
      statuts={STATUTS}
      libelle={(statut) => t(`avis.filtres.${statut}`)}
      vide={t(`avis.vides.${filtre.statut}`)}
      filtre={filtre}
      modifier={modifier}
      liste={liste}
      identifier={({ id }) => id}
      ligne={(avis) => (
        <>
          <span className="ligne-texte">
            <b>
              {avis.auteur} → {avis.cible}
            </b>
            <small>
              {avis.vehicule} · {avis.reference}
            </small>
          </span>
          {OBJETS.filter((objet) => avis[objet]?.statut === filtre.statut).map((objet) => (
            <Badge key={objet} ton={TONS[filtre.statut]}>
              {t(`avis.${objet}`)}
            </Badge>
          ))}
        </>
      )}
      detail={(id) => <Dossier key={id} id={id} />}
    />
  );
}

function Dossier({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useDetail('reviews', id);
  if (isPending) return <Chargement />;
  if (!data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return <Contenu avis={data} />;
}

function Contenu({ avis }: { avis: ReponseAvisAdmin }) {
  const { t } = useTranslation();
  const [choix, setChoix] = useState<Proposition | null>(null);

  const proposer = (objet: Objet, action: ActionAvis, vuLe: string): Proposition => {
    const publier = action === 'publier';
    return {
      titre: t(`avis.actions.${action}`),
      texte: t(`avis.textes.${objet}.${publier ? 'publier' : 'rejeter'}`),
      fait: t(publier ? 'avis.publie' : 'avis.nonPublie'),
      ton: publier ? 'ok' : 'danger',
      action: publier ? 'approve' : 'reject',
      // Le texte que l'agent a sous les yeux : l'API refuse s'il a changé.
      corps: { objet, vuLe },
      motif: publier ? undefined : 'auteur',
    };
  };

  return (
    <article className="carte dossier">
      <header>
        <h2>{avis.vehicule}</h2>
        <Badge ton={avis.visibleLe ? 'vert' : 'gris'}>
          {t(avis.visibleLe ? 'avis.visible' : 'avis.cache')}
        </Badge>
      </header>
      <Bandeau ton="bleu">{t('avis.regle')}</Bandeau>
      <Informations
        lignes={[
          [t(avis.parClient ? 'avis.client' : 'avis.loueur'), avis.auteur],
          [t(avis.parClient ? 'avis.loueur' : 'avis.client'), avis.cible],
          [
            t(avis.parClient ? 'avis.noteLoueur' : 'avis.noteClient'),
            t('avis.surCinq', { note: avis.note }),
          ],
          ...(avis.noteVehicule === null
            ? []
            : ([
                [t('avis.noteVehicule'), t('avis.surCinq', { note: avis.noteVehicule })],
              ] satisfies [string, string][])),
          [t('avis.reservation'), avis.reference],
          [t('avis.creeLe'), formaterInstant(avis.creeLe)],
        ]}
      />
      {OBJETS.map((objet) => {
        const texte = avis[objet];
        if (!texte) return null;
        const { statut, motifRejet, date } = texte;
        const auteur = objet === 'commentaire' ? avis.auteur : avis.cible;
        return (
          <Section key={objet} titre={t(`avis.${objet}`)}>
            <p className="discret">
              {auteur} · {formaterInstant(date)}{' '}
              <Badge ton={TONS[statut]}>{t(`avis.statuts.${statut}`)}</Badge>
            </p>
            <p className="description">{texte.texte}</p>
            {motifRejet && <Bandeau ton="ambre">{t('avis.motif', { motif: motifRejet })}</Bandeau>}
            <div className="actions">
              {actionsAvis(statut).map((action) => (
                <button
                  key={action}
                  type="button"
                  className={`bouton ${action === 'publier' ? 'ok' : 'danger'}`}
                  onClick={() => setChoix(proposer(objet, action, date))}
                >
                  {t(`avis.actions.${action}`)}
                </button>
              ))}
            </div>
          </Section>
        );
      })}
      {choix && (
        <Decision
          domaine="reviews"
          id={avis.id}
          proposition={choix}
          fermer={() => setChoix(null)}
        />
      )}
    </article>
  );
}
