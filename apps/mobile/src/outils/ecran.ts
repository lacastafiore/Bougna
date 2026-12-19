import { seuils } from '@bougna/ui';
import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';

export type Format = 'mobile' | 'tablette' | 'bureau';

export function useFormat(): Format {
  const { width } = useWindowDimensions();
  if (width < seuils.tablette) return 'mobile';
  return width < seuils.bureau ? 'tablette' : 'bureau';
}

/** Secondes restantes avant une échéance, même si l'application passe en arrière-plan. */
export function useCompteARebours(): [restant: number, lancer: (secondes: number) => void] {
  const [echeance, setEcheance] = useState(0);
  const [maintenant, setMaintenant] = useState(0);
  useEffect(() => {
    if (echeance === 0) return;
    const minuterie = setInterval(() => {
      setMaintenant(Date.now());
      if (Date.now() >= echeance) clearInterval(minuterie);
    }, 500);
    return () => clearInterval(minuterie);
  }, [echeance]);
  const lancer = (secondes: number) => {
    setMaintenant(Date.now());
    setEcheance(Date.now() + secondes * 1000);
  };
  return [Math.max(0, Math.ceil((echeance - maintenant) / 1000)), lancer];
}
