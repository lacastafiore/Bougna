import { useRouter, useSearchParams } from 'next/navigation';
import { ecrireFiltre, type Filtre, lireFiltre } from './filtre';

export function useFiltre<S extends string>(statuts: readonly [S, ...S[]]) {
  const router = useRouter();
  const filtre = lireFiltre(new URLSearchParams(useSearchParams()), statuts);
  const modifier = (changement: Partial<Filtre<S>>) =>
    router.push(ecrireFiltre({ ...filtre, ...changement }, statuts[0]), { scroll: false });
  return { filtre, modifier };
}
