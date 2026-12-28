import type { ReponseReservation } from '@bougna/shared';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Bouton } from '@/composants/Bouton';

/** Sur la réservation : écrire à l'autre partie. Absent tant que rien n'est payé. */
export function BoutonMessages({
  reservation: { id, messagerie },
}: {
  reservation: ReponseReservation;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  if (!messagerie.accessible) return null;
  return (
    <Bouton
      genre="secondaire"
      icone="bulle"
      titre={
        messagerie.nonLus > 0
          ? t('messagerie.nonLus', { count: messagerie.nonLus })
          : t('messagerie.ouvrir')
      }
      onPress={() =>
        router.navigate({ pathname: '/messages/[id]', params: { id } }, { withAnchor: true })
      }
    />
  );
}
