import { MoyenPaiement, type ReponseReservation, schemaInitiationPaiement } from '@bougna/shared';
import { couleurs, espaces } from '@bougna/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { ErreurApi } from '@/api/erreurs';
import { CLE_RESERVATIONS, usePaiement, usePayer, useReservation } from '@/api/location';
import { useConfig, useMoi } from '@/api/requetes';
import { useSession } from '@/api/session';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { Champ } from '@/composants/Champ';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { Etapes } from '@/composants/Etapes';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { AnnulerReservation } from '@/ecrans/AnnulerReservation';
import { Prix } from '@/ecrans/Prix';
import { formaterInstant, formaterPeriode } from '@/outils/dates';
import { useFormulaire } from '@/outils/formulaire';
import { useCleIdempotence } from '@/outils/idempotence';
import { formaterDuree } from '@/outils/messages';
import { formaterMontant } from '@/outils/montants';
import { chercherAutre } from '@/outils/recherche';
import { enAttenteOperateur } from '@/outils/reservation';

/** CLI-04, étape 3 (US-CLI-06). Le résultat vient toujours du serveur. */
export default function PagePaiement() {
  const { t } = useTranslation();
  const router = useRouter();
  const [renoncer, setRenoncer] = useState(false);
  const { id } = useLocalSearchParams<{ id: string }>();
  const connecte = useSession((s) => s.statut === 'connecte');
  const { data: reservation, error, refetch } = useReservation(id, connecte);
  const paiementEnvoye = usePayer();
  // Le serveur clôt la réservation dans la minute ; son refus suffit à le dire.
  const depassee =
    paiementEnvoye.error instanceof ErreurApi &&
    paiementEnvoye.error.code === 'RESERVATION_EXPIREE';
  if (!connecte) return <Redirect href="/reservations" />;
  const page = {
    titre: t('paiement.titre'),
    retour: () => router.dismissTo({ pathname: '/reservations/[id]', params: { id } }),
  };
  if (!reservation) {
    return (
      <Ecran {...page}>
        {error ? (
          <EtatErreur erreur={error} reessayer={() => void refetch()} />
        ) : (
          <Squelette hauteurs={[30, 120, 160]} />
        )}
      </Ecran>
    );
  }
  const { statut, paiement } = reservation;
  if (statut !== 'EN_ATTENTE_PAIEMENT' || depassee) {
    return (
      <Ecran {...page}>
        <Resultat reservation={reservation} depassee={depassee} />
      </Ecran>
    );
  }
  return (
    <Ecran {...page}>
      <Etapes actuelle="paiement" />
      <Delai echeance={reservation.expireLe} />
      <Carte titre={`${reservation.vehicule.marque} ${reservation.vehicule.modele}`}>
        <Texte>{formaterPeriode(reservation.debut, reservation.fin)}</Texte>
        <Prix montants={reservation} />
      </Carte>
      {paiement && enAttenteOperateur(paiement.statut) ? (
        <Attente paiementId={paiement.id} />
      ) : (
        <Formulaire reservation={reservation} paiement={paiementEnvoye} />
      )}
      <Bouton genre="lien" titre={t('paiement.renoncer')} onPress={() => setRenoncer(true)} />
      {renoncer && (
        <AnnulerReservation reservation={reservation} onFermer={() => setRenoncer(false)} />
      )}
    </Ecran>
  );
}

/** Temps restant, donné à titre indicatif : seul le serveur ferme le paiement. */
function Delai({ echeance }: { echeance: string | null }) {
  const { t } = useTranslation();
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const minuterie = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(minuterie);
  }, []);
  if (!echeance) return null;
  const restant = Math.ceil((Date.parse(echeance) - maintenant) / 1000);
  return (
    <Bandeau ton="attention">
      {restant > 0
        ? t('paiement.restant', { duree: formaterDuree(restant) })
        : t('paiement.delaiFini')}
    </Bandeau>
  );
}

function Formulaire({
  reservation,
  paiement,
}: {
  reservation: ReponseReservation;
  paiement: ReturnType<typeof usePayer>;
}) {
  const { t } = useTranslation();
  const { data: moi } = useMoi();
  const config = useConfig();
  const cle = useCleIdempotence();
  const formulaire = useFormulaire<{ moyen: MoyenPaiement; telephone: string | null }>({
    moyen: 'AIRTEL_MONEY',
    telephone: null,
  });
  const { valeurs, erreurs, changer } = formulaire;
  const telephone = valeurs.telephone ?? moi?.telephone ?? '';

  const payer = () => {
    const corps = formulaire.valider(schemaInitiationPaiement, {
      reservationId: reservation.id,
      moyen: valeurs.moyen,
      telephone,
    });
    // Après un échec, le même numéro doit pouvoir être débité à nouveau.
    if (corps) paiement.mutate({ corps, cle: cle([corps, reservation.paiement?.id]) });
  };
  return (
    <>
      {reservation.paiement?.statut === 'ECHOUE' && !paiement.isPending && (
        <Bandeau ton="erreur" titre={t('paiement.echec')}>
          {t('paiement.echecTexte')}
        </Bandeau>
      )}
      <Puces
        titre={t('paiement.moyen')}
        options={Object.values(MoyenPaiement).map((valeur) => ({
          valeur,
          libelle: t(`paiement.moyens.${valeur}`),
        }))}
        valeur={valeurs.moyen}
        onChange={(moyen) => moyen && changer('moyen', moyen)}
      />
      <Champ
        libelle={t('paiement.numero')}
        aide={t('paiement.numeroAide')}
        inputMode="tel"
        autoComplete="tel"
        value={telephone}
        onChangeText={(valeur) => changer('telephone', valeur)}
        erreur={erreurs.telephone}
      />
      {config.data?.paiementSimule && <Bandeau ton="info">{t('paiement.simulation')}</Bandeau>}
      <BandeauErreur erreur={paiement.error} />
      <Bouton
        titre={t('paiement.payer', { montant: formaterMontant(reservation.montantTotal) })}
        enCours={paiement.isPending}
        onPress={payer}
      />
    </>
  );
}

/** Le client valide sur son téléphone ; la page suit la réponse de l'opérateur. */
function Attente({ paiementId }: { paiementId: string }) {
  const { t } = useTranslation();
  const requetes = useQueryClient();
  const { data, error } = usePaiement(paiementId);
  const fini = data !== undefined && !enAttenteOperateur(data.statut);
  useEffect(() => {
    if (fini) void requetes.invalidateQueries({ queryKey: CLE_RESERVATIONS });
  }, [fini, requetes]);
  return (
    <Carte>
      <View style={{ alignItems: 'center', gap: espaces.m }} accessibilityLiveRegion="polite">
        <ActivityIndicator size="large" color={couleurs.bleu600} />
        <Texte variante="sousTitre" style={{ textAlign: 'center' }}>
          {t('paiement.attente')}
        </Texte>
        {data && (
          <Texte style={{ textAlign: 'center' }}>
            {t('paiement.attenteTexte', {
              moyen: t(`paiement.moyens.${data.moyen}`),
              montant: formaterMontant(data.montant),
            })}
          </Texte>
        )}
      </View>
      <Texte variante="petit">{t('paiement.attenteAide')}</Texte>
      <BandeauErreur erreur={error} />
    </Carte>
  );
}

function Resultat({
  reservation,
  depassee,
}: {
  reservation: ReponseReservation;
  depassee: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { id, statut, reponseLoueurAvant } = reservation;
  const detail = { pathname: '/reservations/[id]', params: { id } } as const;
  if (statut === 'EXPIREE' || depassee) {
    return (
      <EtatVide icone="attente" titre={t('paiement.expiree')} texte={t('paiement.expireeTexte')}>
        <Bouton
          titre={t('reservation.autre')}
          onPress={() => {
            chercherAutre(reservation);
            router.navigate('/recherche');
          }}
        />
        <Bouton genre="lien" titre={t('paiement.voir')} onPress={() => router.dismissTo(detail)} />
      </EtatVide>
    );
  }
  if (statut !== 'CONFIRMEE' && statut !== 'EN_ATTENTE_LOUEUR') return <Redirect href={detail} />;
  const confirmee = statut === 'CONFIRMEE';
  return (
    <EtatVide
      icone={confirmee ? 'valide' : 'attente'}
      titre={t(confirmee ? 'paiement.confirmee' : 'paiement.demande')}
      texte={
        confirmee
          ? t('paiement.confirmeeTexte')
          : t('paiement.demandeTexte', {
              date: reponseLoueurAvant ? formaterInstant(reponseLoueurAvant) : '',
            })
      }
    >
      <Bouton titre={t('paiement.voir')} onPress={() => router.dismissTo(detail)} />
    </EtatVide>
  );
}
