import type { EtatReservation } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReservationsAJour } from '@/api/location';
import { useNombreDemandes, useReservationsRecues } from '@/api/loueur';
import { EcranListe } from '@/composants/EcranListe';
import { EtatVide } from '@/composants/Etats';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { CarteReservation } from './CarteReservation';

const ONGLETS = [
  'a_traiter',
  'a_venir',
  'en_cours',
  'terminees',
  'annulees',
] as const satisfies EtatReservation[];

/** LOU-04 : demandes et locations, côté loueur. */
export function ReservationsRecues() {
  const { t } = useTranslation();
  const [onglet, setOnglet] = useState<EtatReservation>('a_traiter');
  useReservationsAJour();
  const requete = useReservationsRecues(onglet, true);
  const demandes = useNombreDemandes(true);
  return (
    <EcranListe
      requete={requete}
      rendre={(reservation, vertical) => (
        <CarteReservation reservation={reservation} vertical={vertical} />
      )}
      entete={
        <>
          <Texte variante="titre">{t('recues.titre')}</Texte>
          <Puces
            defilant
            titre={t('recues.titre')}
            titreVisible={false}
            options={ONGLETS.map((valeur) => ({
              valeur,
              libelle:
                valeur === 'a_traiter' && demandes > 0
                  ? t('recues.aTraiter', { nombre: demandes })
                  : t(`recues.onglets.${valeur}`),
            }))}
            valeur={onglet}
            onChange={(valeur) => valeur && setOnglet(valeur)}
          />
        </>
      }
      vide={<EtatVide icone="demandes" titre={t(`recues.vides.${onglet}`)} />}
    />
  );
}
