import { useRef } from 'react';

const nouvelleCle = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (octet) =>
    octet.toString(16).padStart(2, '0'),
  ).join('');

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
