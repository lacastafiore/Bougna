import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useMoi } from '@/api/requetes';
import { useSession } from '@/api/session';
import { Ecran } from '@/composants/Ecran';
import { EtatVide } from '@/composants/Etats';
import { Logo } from '@/composants/Logo';
import { Texte } from '@/composants/Texte';
import { View } from 'react-native';

/** CLI-01. La recherche arrive avec le lot 2. */
export default function Accueil() {
  const { t } = useTranslation();
  const espace = useSession((s) => s.espace);
  const { data: moi } = useMoi();
  if (espace === 'loueur') return <Redirect href="/annonces" />;
  return (
    <Ecran>
      <Logo />
      <View>
        <Texte>
          {moi ? t('accueil.bonjourPrenom', { prenom: moi.prenom }) : t('accueil.bonjour')}
        </Texte>
        <Texte variante="titre">{t('accueil.question')}</Texte>
      </View>
      <EtatVide icone="voiture" titre={t('accueil.aVenirTitre')} texte={t('accueil.aVenir')} />
    </Ecran>
  );
}
