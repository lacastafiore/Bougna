import type { ReponseResumeAnnonce } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge } from '@/composants/Badge';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';
import { etatAnnonce, TONS_ANNONCE } from '@/outils/annonce';
import { formaterMontant } from '@/outils/montants';

export function CarteAnnonce({
  annonce: a,
  vertical,
}: {
  annonce: ReponseResumeAnnonce;
  vertical: boolean;
}) {
  const { t } = useTranslation();
  const etat = etatAnnonce(a);
  return (
    <Link href={{ pathname: '/annonces/[id]', params: { id: a.id } }} asChild>
      <Pressable
        accessibilityRole="link"
        style={StyleSheet.flatten([styles.carte, !vertical && styles.horizontale])}
      >
        <Photo adresse={a.miniature} style={vertical ? styles.photoHaute : styles.photo} />
        <View style={styles.textes}>
          <Badge ton={TONS_ANNONCE[etat]} texte={t(`annonces.etats.${etat}`)} />
          <Texte variante="fort" numberOfLines={1}>
            {`${a.marque} ${a.modele} ${a.annee}`}
          </Texte>
          <Texte variante="petit" numberOfLines={1}>
            {[a.zone, a.ville].filter(Boolean).join(', ')}
          </Texte>
          <Texte variante="fort" couleur="bleu700">
            {t('vehicule.parJour', { prix: formaterMontant(a.prixJour) })}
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
  photo: { width: 104 },
  photoHaute: { width: '100%', aspectRatio: 16 / 10 },
  textes: { flex: 1, minWidth: 0, gap: espaces.xs, padding: espaces.m },
});
