'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSession } from '@/api/session';
import { Chargement } from '@/composants/Elements';
import { ecransPermis } from '@/outils/acces';

/** Ouvre le premier écran du rôle. */
export default function Accueil() {
  const router = useRouter();
  const chemin = ecransPermis(useSession((etat) => etat.moi)?.roles ?? [])[0]?.chemin;
  useEffect(() => {
    if (chemin) router.replace(chemin);
  }, [chemin, router]);
  return <Chargement />;
}
