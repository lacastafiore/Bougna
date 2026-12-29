'use client';

import {
  type ReponseDu,
  type ReponsePaginee,
  type ReponseVersementAdmin,
  StatutRemboursement,
  StatutVersement,
} from '@bougna/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDus, useNombresVersements, useRemboursements, useVersements } from '@/api/finance';
import { Decision, type Proposition } from '@/composants/Decision';
import { Badge, Chargement, EtatErreur, type Ton } from '@/composants/Elements';
import { nombreDePages, Pagination, Puces } from '@/composants/Liste';
import { formaterInstant, formaterMontant } from '@/outils/formats';
import { useFiltre } from '@/outils/useFiltre';

const VUES = ['A_VERSER', 'ECHOUES', 'TOUS', 'REMBOURSEMENTS'] as const;

const TONS: Record<StatutVersement, Ton> = {
  PLANIFIE: 'ambre',
  BLOQUE: 'rouge',
  EN_COURS: 'ambre',
  EFFECTUE: 'vert',
  ECHOUE: 'rouge',
};

/** Versements aux loueurs (US-ADM-04), et remboursements à relancer. */
export function Versements() {
  const { t } = useTranslation();
  const { filtre, modifier } = useFiltre(VUES);
  const { statut: vue, page } = filtre;
  const nombres = useNombresVersements();
  const aTraiter: Partial<Record<(typeof VUES)[number], number>> = {
    A_VERSER: nombres?.aVerser,
    ECHOUES: nombres?.versementsEchoues,
    REMBOURSEMENTS: nombres?.remboursementsEchoues,
  };
  const aller = (suivante: number) => modifier({ page: suivante });
  return (
    <>
      <header className="entete">
        <h1>{t('versement.titre')}</h1>
        <p className="discret">{t('versement.sousTitre')}</p>
      </header>
      <div className="page">
        <Puces
          valeurs={VUES}
          choisie={vue}
          libelle={(valeur) => t(`versement.vues.${valeur}`)}
          nombre={(valeur) => aTraiter[valeur]}
          choisir={(statut) => modifier({ statut, page: 1 })}
        />
        {vue === 'A_VERSER' && <AVerser />}
        {(vue === 'ECHOUES' || vue === 'TOUS') && (
          <Envoyes key={vue} echoues={vue === 'ECHOUES'} page={page} aller={aller} />
        )}
        {vue === 'REMBOURSEMENTS' && <Remboursements page={page} aller={aller} />}
      </div>
    </>
  );
}

function LienReservation({ id, reference }: { id: string; reference: string }) {
  return <Link href={`/transactions?dossier=${id}`}>{reference}</Link>;
}

function AVerser() {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useDus();
  const [choix, setChoix] = useState<ReponseDu | null>(null);
  if (isPending) return <Chargement />;
  if (!data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return (
    <>
      {data.length === 0 ? (
        <p className="etat">{t('versement.rien')}</p>
      ) : (
        <ul className="carte page-liste">
          {data.map((du) => (
            <li key={du.loueur.id}>
              <span className="ligne-texte">
                <b>{du.loueur.nom}</b>
                <small>{du.loueur.telephone}</small>
                {!du.moyenEncaissement && <small>{t('versement.sansMoyen')}</small>}
              </span>
              <span className="montant">{formaterMontant(du.montant)}</span>
              <span className="actions">
                <button
                  type="button"
                  className="bouton principal"
                  aria-label={t('versement.verserA', { nom: du.loueur.nom })}
                  disabled={!du.moyenEncaissement}
                  onClick={() => setChoix(du)}
                >
                  {t('versement.verser')}
                </button>
              </span>
              <Reservations lignes={du.reservations} />
            </li>
          ))}
        </ul>
      )}
      {choix && (
        <Decision
          domaine="payouts"
          proposition={{
            titre: t('versement.confirmer', { montant: formaterMontant(choix.montant) }),
            texte: t('versement.confirmerTexte', { nom: choix.loueur.nom }),
            fait: (reponse) => t(`versement.faits.${(reponse as ReponseVersementAdmin).statut}`),
            ton: 'ok',
            action: '',
            corps: { loueurId: choix.loueur.id, montantAttendu: choix.montant },
          }}
          fermer={() => setChoix(null)}
        />
      )}
    </>
  );
}

function Reservations({
  lignes,
}: {
  lignes: { id: string; reference: string; montant: number; statut: string }[];
}) {
  const { t } = useTranslation();
  return (
    <details>
      <summary>{t('versement.reservations', { count: lignes.length })}</summary>
      <ul>
        {lignes.map(({ id, reference, montant, statut }) => (
          <li key={id}>
            <LienReservation id={id} reference={reference} />
            <span>
              {formaterMontant(montant)}
              {statut.startsWith('ANNULEE') && ` · ${t('versement.partielle')}`}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Liste paginée avec son chargement, son erreur et son état vide. */
function Page<T>({
  liste,
  vide,
  page,
  aller,
  children,
}: {
  liste: UseQueryResult<ReponsePaginee<T>>;
  vide: string;
  page: number;
  aller: (page: number) => void;
  children: (element: T) => ReactNode;
}) {
  const { data, error, isPending, refetch } = liste;
  if (isPending) return <Chargement />;
  if (!data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return (
    <>
      {data.data.length === 0 ? (
        <p className="etat">{vide}</p>
      ) : (
        <ul className="carte page-liste">{data.data.map(children)}</ul>
      )}
      <Pagination page={page} pages={nombreDePages(data.meta)} aller={aller} />
    </>
  );
}

interface PropsPage {
  page: number;
  aller: (page: number) => void;
}

function Envoyes({ echoues, page, aller }: PropsPage & { echoues: boolean }) {
  const { t } = useTranslation();
  const liste = useVersements(echoues ? StatutVersement.ECHOUE : undefined, page);
  const [choix, setChoix] = useState<ReponseVersementAdmin | null>(null);
  return (
    <>
      <Page
        liste={liste}
        page={page}
        aller={aller}
        vide={t(echoues ? 'versement.aucunEchec' : 'versement.aucun')}
      >
        {(versement) => (
          <li key={versement.id}>
            <span className="ligne-texte">
              <b>{versement.loueur.nom}</b>
              <small>
                {formaterInstant(versement.dateEffective ?? versement.datePrevue)} ·{' '}
                {t(`versement.moyens.${versement.moyen.type}`)} {versement.moyen.numeroMasque}
              </small>
            </span>
            <span className="montant">{formaterMontant(versement.montant)}</span>
            <Badge ton={TONS[versement.statut]}>{t(`versement.statuts.${versement.statut}`)}</Badge>
            {versement.statut === StatutVersement.ECHOUE && (
              <span className="actions">
                <button type="button" className="bouton" onClick={() => setChoix(versement)}>
                  {t('versement.relancer')}
                </button>
              </span>
            )}
            <Reservations lignes={versement.reservations} />
          </li>
        )}
      </Page>
      {choix && (
        <Decision
          domaine="payouts"
          id={choix.id}
          proposition={{
            titre: t('versement.relancer'),
            texte: t('versement.relancerTexte', {
              montant: formaterMontant(choix.montant),
              nom: choix.loueur.nom,
            }),
            fait: (reponse) => t(`versement.faits.${(reponse as ReponseVersementAdmin).statut}`),
            ton: 'ok',
            action: 'retry',
          }}
          fermer={() => setChoix(null)}
        />
      )}
    </>
  );
}

function Remboursements({ page, aller }: PropsPage) {
  const { t } = useTranslation();
  const liste = useRemboursements(StatutRemboursement.ECHOUE, page);
  const [choix, setChoix] = useState<{ id: string; proposition: Proposition } | null>(null);
  return (
    <>
      <Page liste={liste} page={page} aller={aller} vide={t('versement.aucunRemboursement')}>
        {({ id, reservation, date, motif, montant }) => (
          <li key={id}>
            <span className="ligne-texte">
              <LienReservation {...reservation} />
              <small>
                {formaterInstant(date)} · {motif}
              </small>
            </span>
            <span className="montant">{formaterMontant(montant)}</span>
            <span className="actions">
              <button
                type="button"
                className="bouton"
                onClick={() =>
                  setChoix({
                    id,
                    proposition: {
                      titre: t('versement.relancer'),
                      texte: t('versement.relancerRemboursement', {
                        montant: formaterMontant(montant),
                      }),
                      fait: t('versement.remboursementRelance'),
                      ton: 'ok',
                      action: 'retry',
                    },
                  })
                }
              >
                {t('versement.relancer')}
              </button>
            </span>
          </li>
        )}
      </Page>
      {choix && <Decision domaine="refunds" {...choix} fermer={() => setChoix(null)} />}
    </>
  );
}
