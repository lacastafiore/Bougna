import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useMoi } from '@/api/requetes';
import { useSession } from '@/api/session';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EtatVide } from '@/composants/Etats';

/** LOU-02. Les annonces arrivent avec le lot 3. */
export default function Annonces() {
  const { t } = useTranslation();
  const router = useRouter();
  const espace = useSession((s) => s.espace);
  const { data: moi } = useMoi();
  if (espace !== 'loueur') return <Redirect href="/" />;
  const aVerifier = moi?.statutKyc === 'NON_SOUMIS' || moi?.statutKyc === 'REJETE';
  return (
    <Ecran titre={t('annonces.titre')}>
      <EtatVide
        icone="voiture"
        titre={t('annonces.aVenirTitre')}
        texte={aVerifier ? t('annonces.aVenir') : undefined}
      >
        {aVerifier && (
          <Bouton
            titre={t('annonces.identite')}
            icone="identite"
            onPress={() => router.push('/profil/identite')}
          />
        )}
      </EtatVide>
    </Ecran>
  );
}
