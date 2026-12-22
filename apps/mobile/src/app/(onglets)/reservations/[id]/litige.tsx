import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useReservation, useReservationsAJour } from '@/api/location';
import { useSession } from '@/api/session';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { SignalerProbleme, SuiviLitige } from '@/ecrans/Litige';

/** Problème signalé par le client ou le loueur, du jour du départ au jour du retour. */
export default function PageLitige() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const connecte = useSession((s) => s.statut === 'connecte');
  useReservationsAJour();
  const { data, error, refetch } = useReservation(id, connecte);
  const revenir = () => router.dismissTo({ pathname: '/reservations/[id]', params: { id } });
  if (!connecte) return <Redirect href="/reservations" />;
  return (
    <Ecran titre={t('litige.probleme')} retour={revenir} largeur={640}>
      {data ? (
        <>
          {data.litigePossible && <SignalerProbleme reservation={data} />}
          {data.litiges.map((litige) => (
            <SuiviLitige key={litige.id} reservation={data} litige={litige} />
          ))}
          {!data.litigePossible && data.litiges.length === 0 && (
            <EtatVide icone="alerte" titre={t('litige.ferme')} texte={t('litige.fermeTexte')}>
              <Bouton titre={t('commun.retour')} onPress={revenir} />
            </EtatVide>
          )}
        </>
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[120, 180, 160]} />
      )}
    </Ecran>
  );
}
