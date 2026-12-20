'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/api/session';
import { Chargement } from '@/composants/Elements';
import { ecransPermis } from '@/outils/acces';

/** Ouvre le premier écran du rôle. */
export default function Accueil() {
  const { t } = useTranslation();
  const router = useRouter();
  const chemin = ecransPermis(useSession((etat) => etat.moi)?.roles ?? [])[0]?.chemin;
  useEffect(() => {
    if (chemin) router.replace(chemin);
  }, [chemin, router]);
  if (chemin) return <Chargement />;
  return (
    <div className="etat">
      <h1>{t('navigation.aucunEcran')}</h1>
      <p>{t('navigation.aucunEcranTexte')}</p>
    </div>
  );
}
