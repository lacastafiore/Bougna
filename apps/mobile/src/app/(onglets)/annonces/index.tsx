import { espaces } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAnnonces, useLoueurAJour } from '@/api/loueur';
import { useMoi } from '@/api/requetes';
import { Badge } from '@/composants/Badge';
import { Bandeau } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { EcranListe } from '@/composants/EcranListe';
import { EtatVide } from '@/composants/Etats';
import { Logo } from '@/composants/Logo';
import { Texte } from '@/composants/Texte';
import { CarteAnnonce } from '@/ecrans/CarteAnnonce';
import { Cloche } from '@/ecrans/Cloche';
import { Sanctions } from '@/ecrans/Sanctions';
import { useFormat } from '@/outils/ecran';

/** LOU-02 : annonces du loueur. */
export default function MesAnnonces() {
  const { t } = useTranslation();
  const router = useRouter();
  // Ailleurs, le menu porte déjà le logo.
  const mobile = useFormat() === 'mobile';
  const { data: moi } = useMoi();
  useLoueurAJour();
  const requete = useAnnonces(true);
  const nouvelle = () => router.push('/annonces/nouvelle');
  const vide = requete.data?.pages[0]?.meta.total === 0;
  const suspendu = moi?.statutKyc === 'SUSPENDU';
  // Suspendu aussi : une nouvelle pièce lève une suspension pour expiration.
  const aDeposer = moi !== undefined && moi.statutKyc !== 'EN_ATTENTE';
  return (
    <EcranListe
      requete={requete}
      rendre={(annonce, vertical) => <CarteAnnonce annonce={annonce} vertical={vertical} />}
      entete={
        <>
          {mobile && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Logo />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaces.m }}>
                <Badge ton="info" texte={t('annonces.espace')} />
                <Cloche />
              </View>
            </View>
          )}
          <Texte variante="titre">{t('annonces.titre')}</Texte>
          <Sanctions />
          {moi && moi.statutKyc !== 'VALIDE' && (
            <>
              <Bandeau
                ton={suspendu ? 'erreur' : 'attente'}
                titre={t(suspendu ? 'identite.statuts.SUSPENDU.titre' : 'annonces.identiteTitre')}
              >
                {t(suspendu ? 'identite.statuts.SUSPENDU.texte' : 'annonces.identiteTexte')}
              </Bandeau>
              {aDeposer && (
                <Bouton
                  genre="secondaire"
                  icone="identite"
                  titre={t('annonces.identite')}
                  onPress={() => router.navigate('/profil/identite')}
                />
              )}
            </>
          )}
          {!vide && <Bouton icone="plus" titre={t('annonces.nouvelle')} onPress={nouvelle} />}
        </>
      }
      vide={
        <EtatVide icone="voiture" titre={t('annonces.aucune')} texte={t('annonces.aucuneTexte')}>
          <Bouton icone="plus" titre={t('annonces.nouvelle')} onPress={nouvelle} />
        </EtatVide>
      }
    />
  );
}
