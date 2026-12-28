import type { ReponseTableauDeBord } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Carte } from '@/composants/Carte';
import { Photo } from '@/composants/Photo';
import { GroupeReglages, LigneReglage } from '@/composants/Reglages';
import { Texte } from '@/composants/Texte';
import type { TypeDocumentVehicule } from '@/outils/annonce';
import { depuisIso, formaterMois, formaterMoisCourt } from '@/outils/dates';
import { formaterMontant, formaterMontantCourt } from '@/outils/montants';
import { hauteurBarre } from '@/outils/statistiques';

const HAUTEUR = 140;

/** Ce qui attend le loueur aujourd'hui. Rien à faire : rien à l'écran. */
export function AFaire({
  demandes,
  papiers,
  moyenEncaissementManquant,
}: ReponseTableauDeBord['aFaire']) {
  const { t } = useTranslation();
  const router = useRouter();
  if (demandes + papiers.length === 0 && !moyenEncaissementManquant) return null;
  return (
    <GroupeReglages titre={t('statistiques.aFaire')}>
      {demandes > 0 && (
        <LigneReglage
          icone="demandes"
          titre={t('statistiques.demandes', { count: demandes })}
          onPress={() => router.navigate('/reservations')}
        />
      )}
      {papiers.map(({ type, vehicule, dateExpiration, expire }) => {
        const papier =
          type === 'PIECE_IDENTITE'
            ? t('profil.identite')
            : t(`annonce.typesDocuments.${type as TypeDocumentVehicule}`);
        return (
          <LigneReglage
            key={`${vehicule?.id} ${type}`}
            danger={expire}
            icone={vehicule ? 'document' : 'identite'}
            titre={vehicule ? t('statistiques.papier', { papier, vehicule: vehicule.nom }) : papier}
            aide={t(expire ? 'statistiques.papierExpire' : 'statistiques.papierBientot', {
              date: depuisIso(dateExpiration),
            })}
            onPress={() =>
              vehicule
                ? router.navigate(
                    { pathname: '/annonces/[id]', params: { id: vehicule.id } },
                    { withAnchor: true },
                  )
                : router.navigate('/profil/identite')
            }
          />
        );
      })}
      {moyenEncaissementManquant && (
        <LigneReglage
          icone="revenus"
          titre={t('statistiques.moyenManquant')}
          aide={t('statistiques.moyenManquantAide')}
          onPress={() => router.navigate('/revenus')}
        />
      )}
    </GroupeReglages>
  );
}

/** Une barre par mois ; en toucher une affiche ce mois. */
export function GraphiqueRevenus({
  tableau: { graphique, mois, termine },
  onChoisir,
}: {
  tableau: ReponseTableauDeBord;
  onChoisir: (mois: string) => void;
}) {
  const { t } = useTranslation();
  const maximum = Math.max(...graphique.map(({ montant }) => montant));
  return (
    <Carte titre={t('statistiques.graphique')}>
      <Texte variante="petit">{t('statistiques.revenusAide')}</Texte>
      <View style={styles.graphique}>
        {graphique.map(({ mois: m, montant }) => {
          const choisi = m === mois;
          const enCours = choisi && !termine;
          return (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityState={{ selected: choisi }}
              accessibilityLabel={[
                formaterMois(m),
                formaterMontant(montant),
                ...(enCours ? [t('statistiques.moisEnCours')] : []),
              ].join(', ')}
              onPress={() => onChoisir(m)}
              style={styles.colonne}
            >
              <View style={styles.piste}>
                <Texte
                  variante="petit"
                  numberOfLines={1}
                  couleur={choisi ? 'encre900' : 'encre500'}
                >
                  {formaterMontantCourt(montant)}
                </Texte>
                <View
                  style={[
                    styles.barre,
                    {
                      height: Math.round(HAUTEUR * hauteurBarre(montant, maximum)),
                      backgroundColor: choisi ? couleurs.bleu600 : couleurs.bleu100,
                    },
                  ]}
                />
              </View>
              <Texte variante="petit" numberOfLines={1} couleur={choisi ? 'encre900' : 'encre500'}>
                {formaterMoisCourt(m)}
              </Texte>
            </Pressable>
          );
        })}
      </View>
      <Texte variante="petit">{t('statistiques.graphiqueAide')}</Texte>
    </Carte>
  );
}

/** Du plus au moins rentable, avec le revenu et l'occupation de chacun. */
export function VehiculesRentables({ vehicules }: Pick<ReponseTableauDeBord, 'vehicules'>) {
  const { t } = useTranslation();
  return (
    <Carte titre={t('statistiques.vehicules')}>
      {vehicules.length === 0 && <Texte>{t('statistiques.aucunVehicule')}</Texte>}
      {vehicules.map((v, i) => (
        <View key={v.id} style={[styles.vehicule, i > 0 && styles.separation]}>
          <Photo adresse={v.miniature} style={styles.photo} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texte variante="fort" numberOfLines={1}>
              {v.nom}
            </Texte>
            <Texte variante="petit" numberOfLines={1}>
              {v.immatriculation}
            </Texte>
            <Texte variante="petit">
              {[
                t('statistiques.vehiculeLocations', { count: v.nbLocations }),
                ...(v.taux === null ? [] : [t('statistiques.vehiculeOccupation', { pct: v.taux })]),
              ].join(' · ')}
            </Texte>
          </View>
          <Texte variante="fort">{formaterMontant(v.revenus)}</Texte>
        </View>
      ))}
    </Carte>
  );
}

const styles = StyleSheet.create({
  graphique: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: espaces.s,
  },
  colonne: { flex: 1, alignItems: 'center', gap: espaces.xs },
  // Une ligne de texte au-dessus de la plus haute barre.
  piste: {
    width: '100%',
    height: HAUTEUR + 24,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: espaces.xs,
    borderBottomWidth: 1,
    borderBottomColor: couleurs.trait,
  },
  barre: {
    width: '100%',
    maxWidth: 36,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  vehicule: { flexDirection: 'row', alignItems: 'center', gap: espaces.m },
  separation: { paddingTop: espaces.m, borderTopWidth: 1, borderTopColor: couleurs.trait },
  photo: { width: 64, height: 48, borderRadius: rayons.champ },
});
