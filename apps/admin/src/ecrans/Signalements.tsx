'use client';

import { FILTRES_SIGNALEMENTS, type ReponseConversationAdmin } from '@bougna/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useConversation, useSignalements } from '@/api/signalements';
import { Decision } from '@/composants/Decision';
import {
  Badge,
  Bandeau,
  Chargement,
  EtatErreur,
  Informations,
  Section,
} from '@/composants/Elements';
import { File } from '@/composants/File';
import { nombreDePages, Pagination } from '@/composants/Liste';
import { formaterInstant } from '@/outils/formats';
import { useFiltre } from '@/outils/useFiltre';

/**
 * Messages signalés entre client et loueur, réservés à l'administrateur. Le dossier
 * ouvert est la réservation : la conversation se lit aussi depuis un litige.
 */
export function Signalements() {
  const { t } = useTranslation();
  const { filtre, modifier } = useFiltre(FILTRES_SIGNALEMENTS);
  const liste = useSignalements(filtre.statut, filtre.page);
  return (
    <File
      titre={t('signalement.titre')}
      sousTitre={t('signalement.sousTitre')}
      vide={t(`signalement.vides.${filtre.statut}`)}
      statuts={FILTRES_SIGNALEMENTS}
      libelle={(statut) => t(`signalement.filtres.${statut}`)}
      filtre={filtre}
      modifier={modifier}
      liste={liste}
      identifier={({ reservationId }) => reservationId}
      ligne={({ vehicule, reference, auteur, signalePar, motif, signaleLe }) => (
        <span className="ligne-texte">
          <b>{vehicule}</b>
          <small>
            {reference} · {formaterInstant(signaleLe)}
          </small>
          <small>{t('signalement.resume', { auteur, signalePar })}</small>
          <small className="message">{motif}</small>
        </span>
      )}
      detail={(id) => <Dossier key={id} id={id} />}
    />
  );
}

function Dossier({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const { data, error, isPending, refetch } = useConversation(id, page);
  if (isPending) return <Chargement />;
  if (!data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return <Contenu conversation={data} changerPage={setPage} />;
}

function Contenu({
  conversation: { data, meta, reservation },
  changerPage,
}: {
  conversation: ReponseConversationAdmin;
  changerPage: (page: number) => void;
}) {
  const { t } = useTranslation();
  const [aTraiter, setATraiter] = useState<string | null>(null);
  return (
    <article className="carte dossier">
      <header>
        <h2>{reservation.vehicule}</h2>
        <Badge ton="gris">{t(`transaction.statuts.${reservation.statut}`)}</Badge>
      </header>
      <Bandeau ton="bleu">{t('signalement.regle')}</Bandeau>
      <Informations
        lignes={[
          [
            t('transaction.reference'),
            <Link key="lien" href={`/transactions?dossier=${reservation.id}`}>
              {reservation.reference}
            </Link>,
          ],
          [t('litige.auteurs.client'), reservation.client],
          [t('litige.auteurs.loueur'), reservation.loueur],
          [t('transaction.debut'), formaterInstant(reservation.debut)],
          [t('transaction.fin'), formaterInstant(reservation.fin)],
        ]}
      />
      <Section titre={t('signalement.conversation')}>
        {data.length === 0 && <p className="discret">{t('signalement.aucunMessage')}</p>}
        <ol className="historique">
          {data.map(({ id, auteur, texte, date, luLe, signalement }) => (
            <li key={id}>
              <b>{reservation[auteur]}</b>
              <small>
                {formaterInstant(date)} ·{' '}
                {luLe
                  ? t('signalement.lu', { date: formaterInstant(luLe) })
                  : t('signalement.nonLu')}
              </small>
              <p className="message">{texte}</p>
              {signalement && (
                <>
                  <Bandeau ton={signalement.traiteLe ? 'gris' : 'ambre'}>
                    <p className="message">
                      {t('signalement.motif', {
                        date: formaterInstant(signalement.signaleLe),
                        motif: signalement.motif,
                      })}
                    </p>
                    {signalement.traiteLe && (
                      <p className="message">
                        {t('signalement.suite', {
                          date: formaterInstant(signalement.traiteLe),
                          suite: signalement.suite,
                        })}
                      </p>
                    )}
                  </Bandeau>
                  {!signalement.traiteLe && (
                    <div className="actions">
                      <button type="button" className="bouton ok" onClick={() => setATraiter(id)}>
                        {t('signalement.traiter')}
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ol>
        <Pagination page={meta.page} pages={nombreDePages(meta)} aller={changerPage} />
      </Section>
      {aTraiter && (
        <Decision
          domaine="reports"
          id={aTraiter}
          proposition={{
            titre: t('signalement.traiter'),
            texte: t('signalement.traiterTexte'),
            fait: t('signalement.traite'),
            ton: 'ok',
            action: 'handle',
            motif: 'interne',
            champMotif: 'suite',
          }}
          fermer={() => setATraiter(null)}
        />
      )}
    </article>
  );
}
