import { couleurs } from '@bougna/ui';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import type * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { i18n } from '@/i18n';
import { lireDonneesPush } from './notifications';
import type { EtatPush, NotificationTouchee } from './push.types';

/** Même nom que dans l'API (notifications/expo-push.ts) et app.json. */
const CANAL = 'default';

/** Chargé à la demande : dans Expo Go, le seul import du module arrête l'application. */
const expo = isRunningInExpoGo()
  ? null
  : // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('expo-notifications') as typeof Notifications);

expo?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Demande l'autorisation si besoin et rend le jeton de ce téléphone. */
export async function preparerPush(demander: boolean): Promise<EtatPush> {
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
    ?.eas?.projectId;
  if (!expo || !projectId) return { statut: 'indisponible' };
  if (Platform.OS === 'android') {
    // Avant toute demande : Android 13 n'affiche la question que si un canal existe.
    await expo.setNotificationChannelAsync(CANAL, {
      name: i18n.t('notifications.canal'),
      importance: expo.AndroidImportance.HIGH,
      lightColor: couleurs.bleu600,
    });
  }
  let autorisation = await expo.getPermissionsAsync();
  if (!autorisation.granted && autorisation.canAskAgain && demander) {
    autorisation = await expo.requestPermissionsAsync();
  }
  if (!autorisation.granted) return { statut: 'refuse' };
  const { data: jeton } = await expo.getExpoPushTokenAsync({ projectId });
  return { statut: 'actif', jeton };
}

/** Les notifications du compte qui se ferme ne restent pas sur l'écran du téléphone. */
export async function effacerPush(): Promise<void> {
  expo?.clearLastNotificationResponse();
  await expo?.dismissAllNotificationsAsync();
}

/** « toucher » reçoit aussi la notification qui vient d'ouvrir l'application fermée. */
export function ecouterPush(
  toucher: (notification: NotificationTouchee) => void,
  recevoir: () => void,
): () => void {
  if (!expo) return () => {};
  let derniere: string | null = null;
  const traiter = ({ notification: { request } }: Notifications.NotificationResponse) => {
    // Au démarrage, la même peut arriver par les deux chemins.
    if (request.identifier === derniere) return;
    derniere = request.identifier;
    expo.clearLastNotificationResponse();
    toucher(lireDonneesPush(request.content.data));
  };
  const abonnements = [
    expo.addNotificationResponseReceivedListener(traiter),
    expo.addNotificationReceivedListener(recevoir),
  ];
  const ouverture = expo.getLastNotificationResponse();
  if (ouverture) traiter(ouverture);
  return () => abonnements.forEach((abonnement) => abonnement.remove());
}
