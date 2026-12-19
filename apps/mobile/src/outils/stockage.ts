import * as SecureStore from 'expo-secure-store';

/** Stockage chiffré du téléphone : jeton de session et préférences (14.1). */
export const stockage = {
  /** Illisible après une restauration du téléphone : on repart d'une session vide. */
  lire: (cle: string): Promise<string | null> => SecureStore.getItemAsync(cle).catch(() => null),
  ecrire: (cle: string, valeur: string): Promise<void> => SecureStore.setItemAsync(cle, valeur),
  effacer: (cle: string): Promise<void> => SecureStore.deleteItemAsync(cle),
};
