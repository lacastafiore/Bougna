import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useVehicules } from '@/api/location';
import { useMoi } from '@/api/requetes';
import { useSession } from '@/api/session';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { Icone } from '@/composants/Icone';
import { Logo } from '@/composants/Logo';
import { Texte } from '@/composants/Texte';
import { CarteVehicule } from '@/ecrans/CarteVehicule';
import { Cloche } from '@/ecrans/Cloche';
import { ChampsRecherche } from '@/ecrans/ChampsRecherche';
import { Sanctions } from '@/ecrans/Sanctions';
import type { Criteres } from '@/outils/criteres';
import { useFormat } from '@/outils/ecran';
import { modifierRecherche, nommerLieu, useRecherche } from '@/outils/recherche';

const NB_PROPOSES = 6;

/** CLI-01 : recherche, catégories et véhicules disponibles. */
export default function Accueil() {
  const { t } = useTranslation();
  const router = useRouter();
  const mobile = useFormat() === 'mobile';
  const espace = useSession((s) => s.espace);
  const { data: moi } = useMoi();
  const { criteres, regles, referentiels, erreur, reessayer } = useRecherche();
  if (espace === 'loueur') return <Redirect href="/annonces" />;

  const ouvrirCatalogue = (categorieId?: string) => {
    modifierRecherche({ filtres: categorieId ? { categorieId } : {} });
    router.navigate('/recherche');
  };
  return (
    <Ecran largeur={1120}>
      {mobile && (
        <View style={[styles.entete, { justifyContent: 'space-between' }]}>
          <Logo />
          <Cloche />
        </View>
      )}
      <View>
        <Texte>
          {moi ? t('accueil.bonjourPrenom', { prenom: moi.prenom }) : t('accueil.bonjour')}
        </Texte>
        <Texte variante="titre">{t('accueil.question')}</Texte>
      </View>
      <Sanctions />
      {criteres && regles ? (
        <>
          <Carte>
            <ChampsRecherche criteres={criteres} regles={regles} villes={referentiels?.villes} />
            <Bouton
              titre={t('accueil.chercher')}
              icone="recherche"
              onPress={() => ouvrirCatalogue()}
            />
          </Carte>
          <Texte variante="sousTitre">{t('accueil.categories')}</Texte>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: espaces.s }}
          >
            {referentiels?.categories.map(({ id, libelle }) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                onPress={() => ouvrirCatalogue(id)}
                style={({ pressed }) => [styles.categorie, pressed && { opacity: 0.7 }]}
              >
                <Icone nom="voiture" taille={20} />
                <Texte variante="petit" couleur="encre900">
                  {libelle}
                </Texte>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.entete}>
            <Texte variante="sousTitre" style={{ flex: 1 }}>
              {t('accueil.disponibles', { lieu: nommerLieu(criteres.lieu, referentiels?.villes) })}
            </Texte>
            <Bouton genre="lien" titre={t('accueil.toutVoir')} onPress={() => ouvrirCatalogue()} />
          </View>
          <Disponibles criteres={{ ...criteres, filtres: {}, tri: 'pertinence' }} />
        </>
      ) : erreur ? (
        <EtatErreur erreur={erreur} reessayer={reessayer} />
      ) : (
        <Squelette hauteurs={[240, 60, 130, 130]} />
      )}
    </Ecran>
  );
}

function Disponibles({ criteres }: { criteres: Criteres }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { data, error, refetch } = useVehicules(criteres, NB_PROPOSES);
  const vehicules = data?.pages[0]?.data;
  if (!vehicules) {
    return error ? (
      <EtatErreur erreur={error} reessayer={() => void refetch()} />
    ) : (
      <Squelette hauteurs={[130, 130]} />
    );
  }
  if (vehicules.length === 0) {
    return (
      <EtatVide
        icone="voiture"
        titre={t('catalogue.aucun')}
        texte={t(
          criteres.lieu.type === 'position' ? 'catalogue.aucunRayon' : 'catalogue.aucunTexte',
        )}
      />
    );
  }
  return (
    <View style={styles.grille}>
      {vehicules.map((vehicule) => (
        <View key={vehicule.id} style={styles[format]}>
          <CarteVehicule vehicule={vehicule} vertical={format !== 'mobile'} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  categorie: {
    minHeight: CIBLE_TACTILE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.s,
    paddingHorizontal: espaces.l,
    borderRadius: rayons.pastille,
    borderWidth: 1,
    borderColor: couleurs.trait,
    backgroundColor: couleurs.carte,
  },
  entete: { flexDirection: 'row', alignItems: 'center', gap: espaces.s },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.l },
  mobile: { width: '100%' },
  tablette: { width: '48%' },
  bureau: { width: '31.8%' },
});
