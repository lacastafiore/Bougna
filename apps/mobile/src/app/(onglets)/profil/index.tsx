import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/api/session';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EtatVide } from '@/composants/Etats';
import { Contact } from '@/ecrans/Contact';
import { Informations } from '@/ecrans/Informations';
import { ListeProfil } from '@/ecrans/ListeProfil';
import { useFormat } from '@/outils/ecran';
import { seConnecter, useRetour } from '@/outils/memoire';

export default function Profil() {
  const { t } = useTranslation();
  const router = useRouter();
  const connecte = useSession((s) => s.statut === 'connecte');
  const loueur = useSession((s) => s.espace === 'loueur');
  const mobile = useFormat() === 'mobile';
  if (connecte) {
    return mobile ? (
      <Ecran titre={t(loueur ? 'profil.menu' : 'profil.titre')}>
        <ListeProfil />
      </Ecran>
    ) : (
      <Ecran titre={t('informations.titre')}>
        <Informations />
      </Ecran>
    );
  }
  return (
    <Ecran>
      <EtatVide icone="profil" titre={t('profil.visiteurTitre')} texte={t('profil.visiteur')}>
        <Bouton titre={t('connexion.valider')} onPress={() => seConnecter(router)} />
        <Bouton
          genre="secondaire"
          titre={t('connexion.creer')}
          onPress={() => {
            useRetour.setState({ page: '/' });
            router.push('/inscription');
          }}
        />
        <Bouton genre="lien" titre={t('profil.cgu')} onPress={() => router.push('/cgu')} />
      </EtatVide>
      <Contact />
    </Ecran>
  );
}
