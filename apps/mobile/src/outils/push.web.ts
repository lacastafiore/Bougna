import type { EtatPush, NotificationTouchee } from './push.types';

/** Pas de push dans le navigateur : la cloche et les emails suffisent. */
export const preparerPush = async (_demander: boolean): Promise<EtatPush> => ({
  statut: 'indisponible',
});
export const effacerPush = async (): Promise<void> => {};
export const ecouterPush =
  (_toucher: (notification: NotificationTouchee) => void, _recevoir: () => void) => () => {};
