import { useTranslation } from 'react-i18next';
import { PageProfil } from '@/composants/PageProfil';
import { Informations } from '@/ecrans/Informations';

export default function PageInformations() {
  const { t } = useTranslation();
  return (
    <PageProfil titre={t('informations.titre')}>
      <Informations />
    </PageProfil>
  );
}
