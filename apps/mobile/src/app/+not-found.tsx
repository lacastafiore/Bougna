import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EtatVide } from '@/composants/Etats';

export default function PageAbsente() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Ecran>
      <EtatVide icone="alerte" titre={t('erreurs.pageAbsente')}>
        <Bouton titre={t('erreurs.revenirAccueil')} onPress={() => router.replace('/')} />
      </EtatVide>
    </Ecran>
  );
}
