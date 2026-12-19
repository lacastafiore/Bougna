import { useState } from 'react';
import type { z } from 'zod';
import { erreursDeChamps } from '@/api/erreurs';

/** Premier message de chaque champ refusé par un schéma partagé. */
export function controler<S extends z.ZodType>(
  schema: S,
  valeurs: unknown,
): { donnees: z.output<S> | null; erreurs: Record<string, string> } {
  const { success, data, error } = schema.safeParse(valeurs);
  if (success) return { donnees: data, erreurs: {} };
  const erreurs: Record<string, string> = {};
  for (const { path, message } of error.issues) erreurs[path.join('.')] ??= message;
  return { donnees: null, erreurs };
}

/**
 * État d'un formulaire, contrôlé avec le même schéma que l'API. L'erreur d'un
 * champ disparaît dès qu'il est modifié.
 */
export function useFormulaire<V extends Record<string, unknown>>(initiales: V) {
  const [valeurs, setValeurs] = useState(initiales);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});

  return {
    valeurs,
    erreurs,
    setErreurs,
    changer<C extends keyof V & string>(champ: C, valeur: V[C]) {
      setValeurs((actuelles) => ({ ...actuelles, [champ]: valeur }));
      setErreurs(({ [champ]: _corrigee, ...autres }) => autres);
    },
    /** Données prêtes à envoyer, ou null après avoir affiché les erreurs. */
    valider<S extends z.ZodType>(schema: S, saisie: unknown = valeurs): z.output<S> | null {
      const resultat = controler(schema, saisie);
      setErreurs(resultat.erreurs);
      return resultat.donnees;
    },
    /** Affiche sous les champs les refus venus de l'API. */
    recevoir(erreur: unknown) {
      setErreurs(erreursDeChamps(erreur));
    },
  };
}
