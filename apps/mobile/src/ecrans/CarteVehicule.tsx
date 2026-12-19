import type { ReponseResultat } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';
import { nommerJours } from '@/outils/messages';
import { formaterMontant } from '@/outils/montants';

/** US-CLI-02 : prix par jour et total de la période demandée. */
export function CarteVehicule({
  vehicule: v,
  vertical,
}: {
  vehicule: ReponseResultat;
  vertical: boolean;
}) {
  const { t } = useTranslation();
  const lieu = [
    [v.zone, v.ville].filter(Boolean).join(', '),
    v.distanceKm !== null &&
      t('catalogue.distance', { distance: v.distanceKm.toLocaleString('fr-FR') }),
  ];
  return (
    <Link href={{ pathname: '/recherche/[id]', params: { id: v.id } }} asChild>
      <Pressable
        accessibilityRole="link"
        style={StyleSheet.flatten([styles.carte, !vertical && styles.horizontale])}
      >
        <Photo adresse={v.miniature} style={vertical ? styles.photoHaute : styles.photo} />
        <View style={styles.textes}>
          <View style={styles.titre}>
            <Texte variante="fort" numberOfLines={1} style={{ flex: 1 }}>
              {`${v.marque} ${v.modele} ${v.annee}`}
            </Texte>
            {v.note !== null && (
              <Texte variante="petit" accessibilityLabel={t('vehicule.note', { note: v.note })}>
                {`★ ${v.note.toLocaleString('fr-FR')}`}
              </Texte>
            )}
          </View>
          <Texte variante="petit" numberOfLines={1}>
            {lieu.filter(Boolean).join(' · ')}
          </Texte>
          <Texte variante="petit" numberOfLines={1}>
            {[
              t(`vehicule.boites.${v.boite}`),
              t(`vehicule.carburants.${v.carburant}`),
              t('vehicule.places', { nombre: v.nbPlaces }),
            ].join(' · ')}
          </Texte>
          <Texte variante="fort" couleur="bleu700">
            {t('vehicule.parJour', { prix: formaterMontant(v.prixJour) })}
          </Texte>
          <Texte variante="petit">
            {`${formaterMontant(v.montantTotal)} · ${nommerJours(v.nbJours)}`}
          </Texte>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  carte: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  horizontale: { flexDirection: 'row' },
  photo: { width: 116 },
  photoHaute: { width: '100%', aspectRatio: 16 / 10 },
  textes: { flex: 1, minWidth: 0, gap: 2, padding: espaces.m },
  titre: { flexDirection: 'row', alignItems: 'center', gap: espaces.s },
});
