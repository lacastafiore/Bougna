import type { EtatReservation } from '@bougna/shared';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReservations, useReservationsAJour } from '@/api/location';
import { useSession } from '@/api/session';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EcranListe } from '@/composants/EcranListe';
import { EtatVide } from '@/composants/Etats';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { CarteReservation } from '@/ecrans/CarteReservation';
import { seConnecter } from '@/outils/memoire';

const ONGLETS = [
  'a_venir',
  'en_cours',
  'terminees',
  'annulees',
] as const satisfies EtatReservation[];

/** CLI-05, US-CLI-07. */
export default function MesReservations() {
  const { t } = useTranslation();
  const router = useRouter();
  const { statut, espace } = useSession();
  const connecte = statut === 'connecte';
  const actif = connecte && espace === 'client';
  const [onglet, setOnglet] = useState<(typeof ONGLETS)[number]>('a_venir');
  useReservationsAJour();
  const requete = useReservations(onglet, actif);
  // À payer tout de suite, sinon le véhicule est libéré : toujours en tête.
  const aPayer = useReservations('a_traiter', actif);
  if (espace === 'loueur') return <Redirect href="/annonces" />;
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
          <Texte variante="titre">{t('reservations.titre')}</Texte>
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
