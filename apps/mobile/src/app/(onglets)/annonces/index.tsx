import { espaces } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useAnnonces, useLoueurAJour, useTableauDeBord } from '@/api/loueur';
import { useMoi } from '@/api/requetes';
import { Badge } from '@/composants/Badge';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { EcranListe } from '@/composants/EcranListe';
import { EtatVide, Squelette } from '@/composants/Etats';
import { Logo } from '@/composants/Logo';
import { Texte } from '@/composants/Texte';
import { CarteAnnonce } from '@/ecrans/CarteAnnonce';
import { Cloche } from '@/ecrans/Cloche';
import { Sanctions } from '@/ecrans/Sanctions';
import { AFaire, Chiffres } from '@/ecrans/Statistiques';
import { jourLocal } from '@/outils/dates';
import { useFormat } from '@/outils/ecran';

/** LOU-02 : accueil du loueur, avec l'essentiel du mois et ses annonces. */
export default function MesAnnonces() {
  const { t } = useTranslation();
  const router = useRouter();
  // Ailleurs, le menu porte déjà le logo.
  const mobile = useFormat() === 'mobile';
  const { data: moi } = useMoi();
  useLoueurAJour();
  const annonces = useAnnonces(true);
  const tableau = useTableauDeBord(true, jourLocal(new Date()).slice(0, 7));
  // Tirer la page vers le bas actualise aussi les chiffres.
  const requete = {
    ...annonces,
    refetch: () => Promise.all([annonces.refetch(), tableau.refetch()]),
  };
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
            <View style={styles.marque}>
              <View style={styles.cote}>
                <Logo hauteur={32} />
              </View>
              <View>
                <Badge ton="info" texte={t('annonces.espace')} />
              </View>
              <View style={[styles.cote, { alignItems: 'flex-end' }]}>
                <Cloche />
              </View>
            </View>
          )}
          {!mobile && <Texte variante="titre">{t('annonces.titre')}</Texte>}
          {tableau.data ? (
            <Chiffres accueil tableau={tableau.data} />
          ) : tableau.error ? (
            <BandeauErreur erreur={tableau.error} />
          ) : (
            <Squelette hauteurs={[110, 100]} />
          )}
          <Sanctions compact />
          {tableau.data && <AFaire {...tableau.data.aFaire} />}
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

const styles = StyleSheet.create({
  marque: { flexDirection: 'row', alignItems: 'center', gap: espaces.s },
  // Deux côtés égaux : l'étiquette reste au centre.
  cote: { flex: 1 },
});
