/**
 * Sur le web, seules des préférences sont gardées ici : le jeton de session est
 * dans un cookie httpOnly que le code de la page ne peut pas lire (14.1).
 * Le stockage peut être bloqué par le navigateur : l'application s'en passe.
 */
export const stockage = {
  async lire(cle: string): Promise<string | null> {
    try {
      return localStorage.getItem(cle);
    } catch {
      return null;
    }
  },
  async ecrire(cle: string, valeur: string): Promise<void> {
    try {
      localStorage.setItem(cle, valeur);
    } catch {
      // Préférence non gardée.
    }
  },
  async effacer(cle: string): Promise<void> {
    try {
      localStorage.removeItem(cle);
    } catch {
      // Rien à effacer.
    }
  },
};
