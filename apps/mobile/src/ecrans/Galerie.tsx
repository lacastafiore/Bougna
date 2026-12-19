import type { ReponsePhoto } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { type ComponentRef, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BoutonIcone } from '@/composants/BoutonIcone';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';

/** Photos à faire glisser, ou à parcourir avec les flèches. */
export function Galerie({ photos }: { photos: ReponsePhoto[] }) {
  const { t } = useTranslation();
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const [largeur, setLargeur] = useState(0);
  const [numero, setNumero] = useState(0);
  const total = photos.length;
  const aller = (vers: number) => {
    setNumero(vers);
    defilement.current?.scrollTo({ x: vers * largeur, animated: true });
  };
  if (total === 0) return <Photo adresse={null} style={{ ...styles.cadre, ...styles.photo }} />;
  return (
    <View style={styles.cadre} onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={defilement}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={100}
        onScroll={(e) => {
          const page = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, largeur));
          if (page >= 0 && page < total) setNumero(page);
        }}
      >
        {photos.map((photo, i) => (
          <Photo
            key={photo.id}
            adresse={photo.url}
            description={t('vehicule.photo', { numero: i + 1, total })}
            style={{ ...styles.photo, width: largeur }}
          />
        ))}
      </ScrollView>
      {total > 1 && (
        <View style={styles.commandes}>
          <BoutonIcone
            icone="retour"
            libelle={t('vehicule.photoPrecedente')}
            desactive={numero === 0}
            onPress={() => aller(numero - 1)}
          />
          <Texte variante="petit" couleur="encre900" style={styles.compteur}>
            {`${numero + 1} / ${total}`}
          </Texte>
          <BoutonIcone
            icone="suite"
            libelle={t('vehicule.photoSuivante')}
            desactive={numero === total - 1}
            onPress={() => aller(numero + 1)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: { overflow: 'hidden', borderRadius: rayons.carte, backgroundColor: couleurs.bleu50 },
  photo: { aspectRatio: 16 / 10 },
  commandes: {
    position: 'absolute',
    right: espaces.s,
    bottom: espaces.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.s,
    padding: espaces.xs,
    borderRadius: rayons.pastille,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  compteur: { minWidth: 36, textAlign: 'center' },
});
