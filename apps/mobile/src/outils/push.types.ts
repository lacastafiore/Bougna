export type EtatPush =
  /** Expo Go, navigateur, ou téléphone sans service de notification. */
  { statut: 'indisponible' } | { statut: 'refuse' } | { statut: 'actif'; jeton: string };

export interface NotificationTouchee {
  id: string | null;
  lien: string | null;
}
