import { useRef } from 'react';

const nouvelleCle = () =>
  ['cle', Date.now(), Math.random(), Math.random()]
    .map((valeur) => valeur.toString(36).replace('0.', ''))
    .join('-')
    .padEnd(16, '0');

/**
 * Clé d'idempotence d'une opération (14.1) : la même tant que la demande ne
 * change pas, pour qu'un nouvel envoi après une coupure n'ait qu'un seul effet.
 */
export function useCleIdempotence(): (demande: unknown) => string {
  const derniere = useRef({ empreinte: '', cle: '' });
  return (demande) => {
    const empreinte = JSON.stringify(demande);
    if (derniere.current.empreinte !== empreinte) {
      derniere.current = { empreinte, cle: nouvelleCle() };
    }
    return derniere.current.cle;
  };
}
