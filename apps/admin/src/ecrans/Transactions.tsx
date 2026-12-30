'use client';

import {
  type ReponseDetailReservationAdmin,
  type ReponseReservationAdmin,
  Role,
  type StatutPaiement,
  type StatutRemboursement,
  type StatutReservation,
  type StatutVersement,
} from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type Criteres,
  exporterTransactions,
  useTotaux,
  useTransaction,
  useTransactions,
} from '@/api/finance';
import { useNombreEnAttente } from '@/api/requetes';
import { useSession } from '@/api/session';
import { annoncer } from '@/composants/Annonces';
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
import { absenceDecidable, annulationPossible, etatAbsence } from '@/outils/actions';
import type { Filtre } from '@/outils/filtre';
import {
  debutDuJour,
  finDuJour,
  formaterInstant,
  formaterJour,
  formaterMontant,
  formaterNombre,
} from '@/outils/formats';
import { messageErreur } from '@/outils/messages';
import { telecharger } from '@/outils/telecharger';
import { useFiltre } from '@/outils/useFiltre';
import { ligneCaution } from './caution';
import { EtatDesLieux } from './EtatDesLieux';

/**
 * Sans EN_LITIGE : un litige ne change pas le statut de la réservation. Les deux
 * premiers sont les clients signalés absents, dont la réservation reste CONFIRMEE.
 */
const ABSENCES = ['A_DECIDER', 'EN_ATTENTE'] as const;
const STATUTS = [
  'TOUS',
  ...ABSENCES,
  'EN_ATTENTE_PAIEMENT',
  'EN_ATTENTE_LOUEUR',
  'CONFIRMEE',
  'EN_COURS',
  'TERMINEE',
  'ANNULEE_CLIENT',
  'ANNULEE_LOUEUR',
  'ANNULEE_ADMIN',
  'REFUSEE',
  'EXPIREE',
] as const;
type Statut = (typeof STATUTS)[number];
const estAbsence = (statut: Statut): statut is (typeof ABSENCES)[number] =>
  (ABSENCES as readonly string[]).includes(statut);

const TONS: Record<StatutReservation, Ton> = {
  EN_ATTENTE_PAIEMENT: 'ambre',
  EN_ATTENTE_LOUEUR: 'ambre',
  CONFIRMEE: 'bleu',
  EN_COURS: 'bleu',
  TERMINEE: 'vert',
  ANNULEE_CLIENT: 'rouge',
  ANNULEE_LOUEUR: 'rouge',
  ANNULEE_ADMIN: 'rouge',
  REFUSEE: 'rouge',
  EXPIREE: 'gris',
  EN_LITIGE: 'rouge',
};

function BadgeReservation({
  statut,
  absence,
}: Pick<ReponseReservationAdmin, 'statut' | 'absence'>) {
  const { t } = useTranslation();
  const etat = absence && etatAbsence(absence);
  if (etat === 'A_DECIDER' || etat === 'EN_ATTENTE') {
    return (
      <Badge ton={etat === 'A_DECIDER' ? 'rouge' : 'ambre'}>{t(`absence.filtres.${etat}`)}</Badge>
    );
  }
  return <Badge ton={TONS[statut]}>{t(`transaction.statuts.${statut}`)}</Badge>;
}

/** ADM-03 : réservations, paiements et remboursements (US-ADM-03). */
export function Transactions() {
  const { t } = useTranslation();
  const { filtre, modifier } = useFiltre(STATUTS);
  const [recherche, setRecherche] = useState('');
  const { statut, du, au, page } = filtre;
  const criteres: Criteres = {
    statut: statut === 'TOUS' || estAbsence(statut) ? undefined : statut,
    absence: estAbsence(statut) ? statut : undefined,
    du: du && debutDuJour(du),
    au: au && finDuJour(au),
    recherche,
  };
  const liste = useTransactions(criteres, page);
  return (
    <File
      titre={t('transaction.titre')}
      sousTitre={t('transaction.sousTitre')}
      resume={
        <>
          {statut !== 'A_DECIDER' && (
            <AlerteAbsences
              voir={() => {
                setRecherche('');
                modifier({
                  statut: 'A_DECIDER',
                  du: undefined,
                  au: undefined,
                  page: 1,
                  dossier: null,
                });
              }}
            />
          )}
          <Totaux criteres={criteres} />
        </>
      }
      outils={
        <Filtres
          filtre={filtre}
          modifier={modifier}
          criteres={criteres}
          chercher={(texte) => {
            setRecherche(texte);
            modifier({ page: 1, dossier: null });
          }}
        />
      }
      vide={t('transaction.vide')}
      filtre={filtre}
      modifier={modifier}
      liste={liste}
      identifier={({ id }) => id}
      ligne={({ reference, vehicule, client, loueur, debut, fin, montantTotal, ...etat }) => (
        <>
          <span className="ligne-texte">
            <b>
              {vehicule.marque} {vehicule.modele}
            </b>
            <small>
              {reference} · {formaterJour(debut)} – {formaterJour(fin)}
            </small>
            <small>
              {client.nom} → {loueur.nom}
            </small>
          </span>
          <span className="ligne-montant">
            <span className="montant">{formaterMontant(montantTotal)}</span>
            <BadgeReservation {...etat} />
          </span>
        </>
      )}
      detail={(id) => <Dossier key={id} id={id} />}
    />
  );
}

/** Une absence à décider ne doit pas se perdre parmi les autres réservations. */
function AlerteAbsences({ voir }: { voir: () => void }) {
  const { t } = useTranslation();
  const admin = useSession((etat) => etat.moi)?.roles.includes(Role.ADMIN);
  const nombre = useNombreEnAttente(admin ? 'bookings' : undefined);
  if (!nombre) return null;
  return (
    <div className="bandeau rouge alerte" role="alert">
      <b>{t('absence.alerte', { count: nombre })}</b>
      <button type="button" className="bouton" onClick={voir}>
        {t('absence.voir')}
      </button>
    </div>
  );
}

/** Quatre totaux sur la période filtrée, sans graphique (arbitrage ÉTAPE 6). */
function Totaux({ criteres }: { criteres: Criteres }) {
  const { t } = useTranslation();
  const { data, error, refetch } = useTotaux(criteres);
  if (error && !data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return (
    <>
      <dl className="totaux">
        {(['volume', 'commission', 'partLoueurs', 'resteAVerser'] as const).map((cle) => (
          <div key={cle} className="carte">
            <dt className="discret">{t(`transaction.totaux.${cle}`)}</dt>
            <dd>{data ? formaterMontant(data[cle]) : '…'}</dd>
          </div>
        ))}
      </dl>
      <p className="discret totaux-note">{t('transaction.totaux.note')}</p>
    </>
  );
}

function Filtres({
  filtre,
  modifier,
  criteres,
  chercher,
}: {
  filtre: Filtre<Statut>;
  modifier: (changement: Partial<Filtre<Statut>>) => void;
  criteres: Criteres;
  chercher: (texte: string) => void;
}) {
  const { t } = useTranslation();
  const date = new Date().toISOString().slice(0, 10);
  const exportation = useMutation({
    mutationFn: () => exporterTransactions(criteres),
    onSuccess: (csv) => telecharger(`bougna-transactions-${date}.csv`, csv),
    onError: (erreur) => annoncer(messageErreur(erreur)),
  });
  const jour = (cle: 'du' | 'au') => (
    <div className="champ">
      <label htmlFor={cle}>{t(`transaction.${cle}`)}</label>
      <input
        // Remis à zéro avec l'adresse : « précédent » doit aussi changer le champ.
        key={filtre[cle] ?? ''}
        id={cle}
        type="date"
        defaultValue={filtre[cle]}
        // À la sortie du champ : une date saisie au clavier passe par des valeurs incomplètes.
        onBlur={({ target }) => {
          const valeur = target.value || undefined;
          if (valeur !== filtre[cle]) modifier({ [cle]: valeur, page: 1, dossier: null });
        }}
        onKeyDown={(evenement) => evenement.key === 'Enter' && evenement.currentTarget.blur()}
      />
    </div>
  );
  return (
    <div className="filtres">
      <form
        className="recherche large"
        role="search"
        onSubmit={(evenement) => {
          evenement.preventDefault();
          chercher(String(new FormData(evenement.currentTarget).get('recherche')).trim());
        }}
      >
        <div className="champ">
          <label htmlFor="recherche">{t('transaction.recherche')}</label>
          <input
            // « Voir », dans l'alerte, efface aussi la recherche.
            key={criteres.recherche}
            defaultValue={criteres.recherche}
            id="recherche"
            name="recherche"
            type="search"
            maxLength={100}
            autoComplete="off"
            placeholder={t('transaction.rechercheAide')}
          />
        </div>
        <button type="submit" className="bouton">
          {t('transaction.chercher')}
        </button>
      </form>
      <div className="champ large">
        <label htmlFor="statut">{t('transaction.statut')}</label>
        <select
          id="statut"
          value={filtre.statut}
          onChange={({ target }) =>
            modifier({ statut: target.value as Statut, page: 1, dossier: null })
          }
        >
          {STATUTS.map((statut) => (
            <option key={statut} value={statut}>
              {statut === 'TOUS'
                ? t('transaction.tous')
                : estAbsence(statut)
                  ? t(`absence.filtres.${statut}`)
                  : t(`transaction.statuts.${statut}`)}
            </option>
          ))}
        </select>
      </div>
      {jour('du')}
      {jour('au')}
      <button
        type="button"
        className="bouton large"
        disabled={exportation.isPending}
        onClick={() => exportation.mutate()}
      >
        {t(exportation.isPending ? 'commun.chargement' : 'transaction.exporter')}
      </button>
    </div>
  );
}

function Dossier({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useTransaction(id);
  if (isPending) return <Chargement />;
  if (!data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return <Contenu transaction={data} />;
}

/** Client signalé absent : ce que disent le loueur et le client, avant de décider. */
function Absence({
  transaction: { absence, decompteAbsence, nbJours },
}: {
  transaction: ReponseDetailReservationAdmin;
}) {
  const { t } = useTranslation();
  if (!absence) return null;
  const { reponse, repondueLe } = absence;
  return (
    <Section titre={t('absence.titre')}>
      <Informations
        lignes={[
          [t('absence.etat'), t(`absence.statuts.${etatAbsence(absence)}`)],
          [t('absence.signaleeLe'), formaterInstant(absence.signaleeLe)],
          [
            t('absence.reponse'),
            reponse && repondueLe
              ? `${t(`absence.reponses.${reponse}`)} · ${formaterInstant(repondueLe)}`
              : t('absence.sansReponse', { date: formaterInstant(absence.repondreAvant) }),
          ],
        ]}
      />
      {absence.texte && <p>{absence.texte}</p>}
      {absence.motif && <p>{t('annonce.motif', { motif: absence.motif })}</p>}
      {decompteAbsence && !decompteAbsence.decidable && (
        <Bandeau ton="ambre">
          {t('absence.patienter', { date: formaterInstant(absence.repondreAvant) })}
        </Bandeau>
      )}
      {decompteAbsence && (
        <>
          <p>
            <b>{t('absence.calcul')}</b>
          </p>
          <Informations
            lignes={[
              [
                t('absence.retenu'),
                t('absence.retenuJours', {
                  count: decompteAbsence.joursRetenus,
                  montant: formaterMontant(decompteAbsence.montantRetenu),
                  jours: formaterNombre(decompteAbsence.joursRetenus),
                  total: nbJours,
                }),
              ],
              [t('absence.rembourse'), formaterMontant(decompteAbsence.montantRembourse)],
              [t('absence.loueur'), formaterMontant(decompteAbsence.montantLoueur)],
              [t('absence.bougna'), formaterMontant(decompteAbsence.montantCommission)],
            ]}
          />
        </>
      )}
    </Section>
  );
}

/** Le paiement attend le choix du client, ou il a suivi sa nouvelle réservation. */
function Remplacement({
  transaction: { remplacement, remplace, montantTotal },
}: {
  transaction: ReponseDetailReservationAdmin;
}) {
  const { t } = useTranslation();
  if (!remplacement && !remplace) return null;
  return (
    <Section titre={t('remplacement.titre')}>
      {remplacement && (
        <>
          <p>
            {t(`remplacement.explications.${remplacement.statut}`, {
              montant: formaterMontant(montantTotal),
              date: formaterInstant(remplacement.expireLe),
            })}
          </p>
          <Informations
            lignes={[
              [
                t('remplacement.propose'),
                remplacement.propose
                  ? `${remplacement.propose.marque} ${remplacement.propose.modele}`
                  : t('remplacement.aucun'),
              ],
            ]}
          />
        </>
      )}
      {remplacement?.nouvelle && (
        <p>
          <Link href={`/transactions?dossier=${remplacement.nouvelle.id}`}>
            {t('remplacement.nouvelle', { reference: remplacement.nouvelle.reference })}
          </Link>
        </p>
      )}
      {remplace && (
        <p>
          {t('remplacement.remplace')}{' '}
          <Link href={`/transactions?dossier=${remplace.id}`}>{remplace.reference}</Link>
        </p>
      )}
    </Section>
  );
}

function Contenu({ transaction }: { transaction: ReponseDetailReservationAdmin }) {
  const { t } = useTranslation();
  const roles = useSession((etat) => etat.moi)?.roles ?? [];
  const [ouverte, setOuverte] = useState<Proposition | null>(null);
  const { id, reference, statut, vehicule, client, loueur, montantRembourse, versement } =
    transaction;
  const annulation = annulationPossible(transaction, roles);
  const proposition: Proposition = {
    titre: t('transaction.annuler'),
    texte: t(annulation === 'libre' ? 'transaction.annulerTexte' : 'transaction.annulerIntegral', {
      montant: formaterMontant(transaction.montantTotal),
    }),
    fait: t('transaction.annulee'),
    ton: 'danger',
    action: 'cancel',
    motif: 'parties',
    remboursement: annulation === 'libre',
  };
  const { absence, decompteAbsence } = transaction;
  const corps = { reponseVueLe: absence?.repondueLe ?? null };
  const absences: Proposition[] =
    decompteAbsence && absenceDecidable(transaction, roles)
      ? [
          {
            titre: t('absence.refuser'),
            texte: t('absence.refuserTexte'),
            fait: t('absence.refusee'),
            ton: 'danger',
            action: 'no-show/reject',
            motif: 'parties',
            corps,
          },
          {
            titre: t('absence.confirmer'),
            texte: t('absence.confirmerTexte', {
              rembourse: formaterMontant(decompteAbsence.montantRembourse),
              loueur: formaterMontant(decompteAbsence.montantLoueur),
            }),
            fait: t('absence.confirmee'),
            ton: 'ok',
            action: 'no-show/confirm',
            corps,
          },
        ]
      : [];
  return (
    <article className="carte dossier">
      <header>
        <h2>
          {vehicule.marque} {vehicule.modele}
        </h2>
        <BadgeReservation statut={statut} absence={transaction.absence} />
      </header>
      {transaction.motifAnnulation && (
        <Bandeau ton="ambre">{t('annonce.motif', { motif: transaction.motifAnnulation })}</Bandeau>
      )}
      <Absence transaction={transaction} />
      <Remplacement transaction={transaction} />
      <Informations
        lignes={[
          [t('transaction.reference'), reference],
          [t('transaction.client'), `${client.nom} · ${client.telephone}`],
          [t('transaction.loueur'), `${loueur.nom} · ${loueur.telephone}`],
          [t('transaction.debut'), formaterInstant(transaction.debut)],
          [t('transaction.fin'), formaterInstant(transaction.fin)],
          [t('transaction.jours'), transaction.nbJours],
          [t('transaction.lieu'), transaction.lieuPrise],
          [t('transaction.creee'), formaterInstant(transaction.creeeLe)],
        ]}
      />
      <Section titre={t('transaction.montants')}>
        <Informations
          lignes={[
            [t('transaction.total'), formaterMontant(transaction.montantTotal)],
            [
              t('transaction.commission', { taux: formaterNombre(transaction.tauxCommission) }),
              formaterMontant(transaction.montantCommission),
            ],
            [t('transaction.netLoueur'), formaterMontant(transaction.montantLoueur)],
            ligneCaution(t, transaction),
            ...(montantRembourse === null
              ? []
              : ([
                  [t('transaction.rembourse'), formaterMontant(montantRembourse)],
                  [
                    t('transaction.partLoueur'),
                    formaterMontant(transaction.partLoueurAnnulation ?? 0),
                  ],
                ] satisfies [string, string][])),
            [
              t('transaction.commissionReelle'),
              transaction.commissionReelle === null
                ? t('transaction.pasAcquise')
                : formaterMontant(transaction.commissionReelle),
            ],
            [
              t('transaction.versement'),
              versement
                ? t(`versement.statuts.${versement.statut as StatutVersement}`)
                : t('transaction.pasVerse'),
            ],
          ]}
        />
      </Section>
      <Section titre={t('transaction.paiements')}>
        {transaction.paiements.length === 0 && (
          <p className="discret">{t('transaction.aucunPaiement')}</p>
        )}
        {transaction.paiements.map((paiement) => (
          <Informations
            key={paiement.id}
            lignes={[
              [
                t(`transaction.moyens.${paiement.moyen}`),
                t(`transaction.statutsPaiement.${paiement.statut as StatutPaiement}`),
              ],
              [t('transaction.montant'), formaterMontant(paiement.montant)],
              [t('transaction.payeur'), paiement.telephonePayeur],
              [t('transaction.date'), formaterInstant(paiement.date)],
              [t('transaction.operateur'), paiement.referenceExterne ?? '—'],
              ...paiement.remboursements.map((remboursement): [string, string] => [
                t('transaction.remboursementDu', { date: formaterInstant(remboursement.date) }),
                `${formaterMontant(remboursement.montant)} · ${t(
                  `transaction.statutsRemboursement.${remboursement.statut as StatutRemboursement}`,
                )}`,
              ]),
            ]}
          />
        ))}
      </Section>
      {transaction.etatsDesLieux.map((etat) => (
        <EtatDesLieux key={etat.type} etat={etat} />
      ))}
      {transaction.litiges.length > 0 && (
        <Section titre={t('litige.titre')}>
          <ol className="historique">
            {transaction.litiges.map((litige) => (
              <li key={litige.id}>
                <b>{t(`litige.motifs.${litige.motif}`)}</b>
                <small>
                  {formaterInstant(litige.ouvertLe)} · {t(`litige.statuts.${litige.statut}`)}
                </small>
                {/* La finance sait qu'il existe ; seul l'administrateur ouvre le dossier. */}
                {roles.includes(Role.ADMIN) && (
                  <Link href={`/litiges?statut=${litige.statut}&dossier=${litige.id}`}>
                    {t('litige.ouvrir')}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </Section>
      )}
      <Section titre={t('kyc.historique')}>
        <ol className="historique">
          {transaction.historique.map(({ date, nouveauStatut, auteur, commentaire }) => (
            <li key={`${date}-${nouveauStatut}`}>
              <b>{t(`transaction.statuts.${nouveauStatut as StatutReservation}`)}</b>
              <small>
                {formaterInstant(date)} · {auteur ?? t('kyc.systeme')}
              </small>
              {commentaire && <p>{commentaire}</p>}
            </li>
          ))}
        </ol>
      </Section>
      {/* Une absence signalée se décide d'abord : elle applique le plafond du client. */}
      {absences.length > 0 ? (
        <div className="actions collees">
          {absences.map((decision) => (
            <button
              key={decision.action}
              type="button"
              className={`bouton ${decision.ton}`}
              onClick={() => setOuverte(decision)}
            >
              {decision.titre}
            </button>
          ))}
        </div>
      ) : (
        annulation && (
          <div className="actions collees">
            <button type="button" className="bouton danger" onClick={() => setOuverte(proposition)}>
              {t('transaction.annuler')}
            </button>
          </div>
        )
      )}
      {ouverte && (
        <Decision
          domaine="bookings"
          id={id}
          proposition={ouverte}
          fermer={() => setOuverte(null)}
        />
      )}
    </article>
  );
}
