import type { ReponseReservation } from '@bougna/shared';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';
import { useConfirmerDepart, useReservation, useReservationsAJour } from '@/api/location';
import { useSession } from '@/api/session';
import { Badge } from '@/composants/Badge';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, DeuxColonnes, Ligne } from '@/composants/Carte';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { Feuille } from '@/composants/Feuille';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';
import { AnnulerReservation } from '@/ecrans/AnnulerReservation';
import { Politique, Prix } from '@/ecrans/Prix';
import { ReservationLoueur } from '@/ecrans/ReservationLoueur';
import { formaterInstant } from '@/outils/dates';
import { annoncer } from '@/outils/memoire';
import { formaterMontant } from '@/outils/montants';
import { chercherAutre } from '@/outils/recherche';
import {
  estAnnulable,
  estSansSuite,
  remboursement,
  remise,
  TONS_RESERVATION,
} from '@/outils/reservation';

/** CLI-05 : suivi d'une réservation et annulation. Le loueur a sa propre vue (LOU-04). */
export default function PageReservation() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const connecte = useSession((s) => s.statut === 'connecte');
  useReservationsAJour();
  const { data, error, refetch } = useReservation(id, connecte);
  if (!connecte) return <Redirect href="/reservations" />;
  return (
    <Ecran
      titre={t('reservation.titre')}
      retour={() => router.dismissTo('/reservations')}
      largeur={1000}
    >
      {data ? (
        <>
          {/* Déjà affichée, elle reste lisible sans réseau. */}
          <BandeauErreur erreur={error} />
          {data.vuePar === 'loueur' ? (
            <ReservationLoueur reservation={data} />
          ) : (
            <Detail reservation={data} />
          )}
        </>
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[90, 180, 160]} />
      )}
    </Ecran>
  );
}

function Detail({ reservation: r }: { reservation: ReponseReservation }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [annuler, setAnnuler] = useState(false);
  const { vehicule, position, contact } = r;
  const { telephone } = contact;
  return (
    <DeuxColonnes
      principale={
        <>
          <Suivi reservation={r} />
          <Carte titre={`${vehicule.marque} ${vehicule.modele} ${vehicule.annee}`}>
            <Photo
              adresse={vehicule.miniature}
              style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 12 }}
            />
            <Ligne
              icone="calendrier"
              libelle={t('reservation.depart')}
              valeur={formaterInstant(r.debut)}
            />
            <Ligne
              icone="calendrier"
              libelle={t('reservation.retour')}
              valeur={formaterInstant(r.fin)}
            />
            <Ligne
              icone="lieu"
              libelle={t(r.adresse ? 'reservation.adresse' : 'reservation.lieu')}
              valeur={[r.adresse, r.lieuPrise].filter(Boolean).join(', ')}
            />
            {r.immatriculation !== null && (
              <Ligne
                icone="voiture"
                libelle={t('reservation.immatriculation')}
                valeur={r.immatriculation}
              />
            )}
            {position && (
              <Bouton
                genre="secondaire"
                icone="lieu"
                titre={t('reservation.itineraire')}
                onPress={() =>
                  void Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${position.latitude},${position.longitude}`,
                  )
                }
              />
            )}
          </Carte>
          <Carte titre={t('reservation.loueur')}>
            <Texte variante="fort">{contact.nom}</Texte>
            {telephone ? (
              <Bouton
                genre="secondaire"
                icone="telephone"
                titre={t('reservation.appeler', { telephone })}
                onPress={() => void Linking.openURL(`tel:${telephone}`)}
              />
            ) : (
              !estSansSuite(r.statut) && (
                <Texte variante="petit">{t('reservation.coordonnees')}</Texte>
              )
            )}
          </Carte>
        </>
      }
      laterale={
        <>
          <Carte titre={t('prix.titre')}>
            <Prix montants={r} />
          </Carte>
          {estAnnulable(r.statut) && (
            <Carte titre={t('prix.annulation')}>
              {r.statut === 'CONFIRMEE' ? (
                <Politique politique={r.politiqueAnnulation} />
              ) : (
                <Texte>
                  {t(
                    r.statut === 'EN_ATTENTE_LOUEUR'
                      ? 'reservation.avantAccord'
                      : 'reservation.avantPaiement',
                  )}
                </Texte>
              )}
              <Bouton
                genre="secondaire"
                titre={t('reservation.annuler')}
                onPress={() => setAnnuler(true)}
              />
            </Carte>
          )}
          {r.statut === 'TERMINEE' && (
            <Bouton
              titre={t('reservation.relouer')}
              onPress={() =>
                router.navigate({ pathname: '/recherche/[id]', params: { id: vehicule.id } })
              }
            />
          )}
          {annuler && <AnnulerReservation reservation={r} onFermer={() => setAnnuler(false)} />}
        </>
      }
    />
  );
}

/** Où en est la réservation, et ce que le client peut faire maintenant. */
function Suivi({ reservation: r }: { reservation: ReponseReservation }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [confirmer, setConfirmer] = useState(false);
  const etatRemise = remise(r, new Date());
  const rendu = remboursement(r);
  const sansReponse = r.statut === 'EXPIREE' && r.reponseLoueurAvant !== null;
  return (
    <Carte>
      <Badge ton={TONS_RESERVATION[r.statut]} texte={t(`reservations.statuts.${r.statut}`)} />
      <Texte variante="petit">{t('reservation.reference', { reference: r.reference })}</Texte>
      <Texte>
        {t(`reservation.explications.${sansReponse ? 'SANS_REPONSE' : r.statut}`, {
          heure: r.expireLe ? formaterInstant(r.expireLe) : '',
          date: r.reponseLoueurAvant ? formaterInstant(r.reponseLoueurAvant) : '',
        })}
      </Texte>
      {r.motifAnnulation !== null && (
        <Texte>{t('reservation.motif', { motif: r.motifAnnulation })}</Texte>
      )}
      {rendu && (
        <Bandeau ton={rendu.fait ? 'succes' : 'info'}>
          {t(rendu.fait ? 'reservation.rembourse' : 'reservation.remboursement', {
            montant: formaterMontant(rendu.montant),
          })}
        </Bandeau>
      )}
      {r.statut === 'EN_ATTENTE_PAIEMENT' && (
        <Bouton
          titre={t('paiement.payer', { montant: formaterMontant(r.montantTotal) })}
          onPress={() =>
            router.push({ pathname: '/reservations/[id]/paiement', params: { id: r.id } })
          }
        />
      )}
      {etatRemise === 'a_confirmer' && (
        <Bouton titre={t('reservation.remise')} onPress={() => setConfirmer(true)} />
      )}
      {etatRemise === 'confirmee' && <Bandeau ton="info">{t('reservation.remiseFaite')}</Bandeau>}
      {estSansSuite(r.statut) && (
        <Bouton
          titre={t('reservation.autre')}
          onPress={() => {
            chercherAutre(r);
            router.navigate('/recherche');
          }}
        />
      )}
      {confirmer && <ConfirmerRemise id={r.id} onFermer={() => setConfirmer(false)} />}
    </Carte>
  );
}

function ConfirmerRemise({ id, onFermer }: { id: string; onFermer: () => void }) {
  const { t } = useTranslation();
  const depart = useConfirmerDepart(id);
  return (
    <Feuille
      titre={t('reservation.remiseTitre')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={depart.error} />
          <Bouton
            titre={t('reservation.remise')}
            enCours={depart.isPending}
            onPress={() =>
              depart.mutate(undefined, {
                onSuccess: () => {
                  annoncer(t('reservation.remiseEnvoyee'));
                  onFermer();
                },
              })
            }
          />
          <Bouton genre="lien" titre={t('commun.fermer')} onPress={onFermer} />
        </>
      }
    >
      <Texte>{t('reservation.remiseTexte')}</Texte>
    </Feuille>
  );
}
