import type { ReponseReservation } from '@bougna/shared';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReservation, useReservationsAJour } from '@/api/location';
import { useSession } from '@/api/session';
import { Bandeau } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { Texte } from '@/composants/Texte';
import { ControlerEtat } from '@/ecrans/ControlerEtat';
import { DetailEtat } from '@/ecrans/Etat';
import { RemplirEtat } from '@/ecrans/RemplirEtat';
import { trouverEtat } from '@/outils/etat';
import { remise } from '@/outils/reservation';

/** État des lieux (US-LOU-05) : rempli par le loueur, contrôlé par le client, puis relu par les deux. */
export default function PageEtat() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const connecte = useSession((s) => s.statut === 'connecte');
  useReservationsAJour();
  const { data, error, refetch } = useReservation(id, connecte);
  const revenir = () => router.dismissTo({ pathname: '/reservations/[id]', params: { id } });
  if (!connecte) return <Redirect href="/reservations" />;
  return (
    <Ecran titre={t('etat.titre')} retour={revenir} largeur={640}>
      {data ? (
        <Contenu reservation={data} revenir={revenir} />
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[60, 180, 220]} />
      )}
    </Ecran>
  );
}

function Contenu({
  reservation,
  revenir,
}: {
  reservation: ReponseReservation;
  revenir: () => void;
}) {
  const { t } = useTranslation();
  const [modifier, setModifier] = useState(false);
  const { vuePar, etatsDesLieux } = reservation;
  const etape = remise(reservation, new Date());
  const depart = trouverEtat(reservation, 'DEPART');

  if (vuePar === 'loueur' && (etape === 'a_confirmer' || (etape === 'confirmee' && modifier))) {
    return <RemplirEtat reservation={reservation} onEnvoye={revenir} />;
  }
  if (vuePar === 'client' && etape === 'a_confirmer' && depart?.confirmeLoueurLe) {
    return (
      <ControlerEtat
        // Refait par le loueur, l'état des lieux est à contrôler en entier.
        key={depart.confirmeLoueurLe}
        reservation={reservation}
        etat={depart}
        etatVuLe={depart.confirmeLoueurLe}
        onFini={revenir}
      />
    );
  }
  const releves = etatsDesLieux.filter(({ confirmeLoueurLe }) => confirmeLoueurLe !== null);
  if (releves.length === 0) {
    return (
      <EtatVide icone="document" titre={t('etat.vide')} texte={t('etat.videTexte')}>
        <Bouton titre={t('commun.retour')} onPress={revenir} />
      </EtatVide>
    );
  }
  return (
    <>
      {etape === 'confirmee' && (
        <>
          <Bandeau ton="info">{t('etat.attenteClient')}</Bandeau>
          <Bouton genre="secondaire" titre={t('etat.modifier')} onPress={() => setModifier(true)} />
        </>
      )}
      {releves.map((etat) => [
        <Texte key={etat.type} variante="sousTitre">
          {t(`recues.etats.${etat.type}`)}
        </Texte>,
        <DetailEtat key={`${etat.type}-detail`} reservation={reservation} etat={etat} />,
      ])}
    </>
  );
}
