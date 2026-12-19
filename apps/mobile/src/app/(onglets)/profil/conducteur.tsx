import { useTranslation } from 'react-i18next';
import { useMoi } from '@/api/requetes';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { PageProfil } from '@/composants/PageProfil';
import { Texte } from '@/composants/Texte';
import { DatesConducteur, PermisConducteur } from '@/ecrans/Conducteur';

/** CLI-06, US-CLI-04 : dates et photo du permis, exigées avant de réserver. */
export default function PageConducteur() {
  const { t } = useTranslation();
  const { data, error, refetch } = useMoi();
  return (
    <PageProfil titre={t('conducteur.titre')}>
      <Texte>{t('conducteur.intro')}</Texte>
      {data ? (
        <>
          <DatesConducteur moi={data} />
          <PermisConducteur depose={data.photoPermisDeposee} />
        </>
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[70, 70, 50, 120]} />
      )}
    </PageProfil>
  );
}
