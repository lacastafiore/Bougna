import type { EtatReservation } from '@bougna/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReservations, useReservationsAJour } from '@/api/location';
import { useSession } from '@/api/session';
import { Bascule } from '@/composants/Bascule';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EcranListe } from '@/composants/EcranListe';
import { EtatVide } from '@/composants/Etats';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { CalendrierReservations } from '@/ecrans/CalendrierReservations';
import { CarteReservation } from '@/ecrans/CarteReservation';
import { ReservationsRecues } from '@/ecrans/ReservationsRecues';
import { seConnecter } from '@/outils/memoire';

const VUES = ['liste', 'calendrier'] as const;
const ONGLETS = [
  'a_venir',
  'en_cours',
  'terminees',
  'annulees',
] as const satisfies EtatReservation[];

/** CLI-05 pour un client, LOU-04 pour un loueur. */
export default function PageReservations() {
  const espace = useSession((s) => s.espace);
  return espace === 'loueur' ? <ReservationsRecues /> : <MesReservations />;
}

/** CLI-05, US-CLI-07. */
function MesReservations() {
  const { t } = useTranslation();
  const router = useRouter();
  const connecte = useSession((s) => s.statut === 'connecte');
  const [vue, setVue] = useState<(typeof VUES)[number]>('liste');
  const [onglet, setOnglet] = useState<(typeof ONGLETS)[number]>('a_venir');
  useReservationsAJour();
  const requete = useReservations(onglet, connecte);
  // À payer tout de suite, sinon le véhicule est libéré : toujours en tête.
  const aPayer = useReservations('a_traiter', connecte);
  if (!connecte) {
    return (
      <Ecran>
        <EtatVide
          icone="calendrier"
          titre={t('reservations.visiteurTitre')}
          texte={t('reservations.visiteur')}
        >
          <Bouton
            titre={t('connexion.valider')}
            onPress={() => seConnecter(router, '/reservations')}
          />
        </EtatVide>
      </Ecran>
    );
  }
  const entete = (
    <>
      <Texte variante="titre">{t('reservations.titre')}</Texte>
      <Bascule
        titre={t('reservations.vue')}
        options={VUES.map((valeur) => ({ valeur, libelle: t(`reservations.vues.${valeur}`) }))}
        valeur={vue}
        onChange={setVue}
      />
    </>
  );
  if (vue === 'calendrier') {
    return (
      <Ecran largeur={1000}>
        {entete}
        <CalendrierReservations />
      </Ecran>
    );
  }
  const aVenir = onglet === 'a_venir';
  return (
    <EcranListe
      requete={{
        ...requete,
        data: aVenir && aPayer.isPending ? undefined : requete.data,
        refetch: () => Promise.all([requete.refetch(), aPayer.refetch()]),
      }}
      avant={aVenir ? aPayer.data?.pages.flatMap((page) => page.data) : undefined}
      rendre={(reservation, vertical) => (
        <CarteReservation reservation={reservation} vertical={vertical} />
      )}
      entete={
        <>
          {entete}
          <Puces
            defilant
            titre={t('reservations.titre')}
            titreVisible={false}
            options={ONGLETS.map((valeur) => ({
              valeur,
              libelle: t(`reservations.onglets.${valeur}`),
            }))}
            valeur={onglet}
            onChange={(valeur) => valeur && setOnglet(valeur)}
          />
        </>
      }
      vide={
        <EtatVide icone="calendrier" titre={t(`reservations.vides.${onglet}`)}>
          <Bouton
            titre={t('reservations.chercher')}
            onPress={() => router.navigate('/recherche')}
          />
        </EtatVide>
      }
    />
  );
}
