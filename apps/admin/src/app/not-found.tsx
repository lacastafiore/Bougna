'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';

export default function PageAbsente() {
  const { t } = useTranslation();
  return (
    <div className="etat">
      <p>{t('erreurs.pageAbsente')}</p>
      <Link href="/" className="bouton">
        {t('erreurs.revenirAccueil')}
      </Link>
    </div>
  );
}
