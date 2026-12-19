import type { ReponsePhoto } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoutonIcone } from '@/composants/BoutonIcone';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';

/** Photos du véhicule. En toucher une l'ouvre en plein écran. */
export function Galerie({ photos }: { photos: ReponsePhoto[] }) {
  const { t } = useTranslation();
  const [largeur, setLargeur] = useState(0);
  const [numero, setNumero] = useState(0);
  const [agrandie, setAgrandie] = useState(false);
  const total = photos.length;
  if (total === 0) return <Photo adresse={null} style={{ ...styles.cadre, ...styles.photo }} />;
  return (
    <View style={styles.cadre} onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}>
      <Pages
        // Au retour du plein écran, la photo regardée reste affichée.
        key={String(agrandie)}
        total={total}
        numero={numero}
        onNumero={setNumero}
        largeur={largeur}
        commandes={styles.commandes}
      >
        {photos.map((photo, i) => (
          <Pressable
            key={photo.id}
            accessibilityRole="button"
            accessibilityLabel={t('vehicule.agrandir', { numero: i + 1, total })}
            onPress={() => {
              setNumero(i);
              setAgrandie(true);
            }}
          >
            <Photo adresse={photo.url} style={{ ...styles.photo, width: largeur }} />
          </Pressable>
        ))}
      </Pages>
      {agrandie && (
        <PleinEcran
          photos={photos}
          numero={numero}
          onNumero={setNumero}
          onFermer={() => setAgrandie(false)}
        />
      )}
    </View>
  );
}

function PleinEcran({
  photos,
  numero,
  onNumero,
  onFermer,
}: {
  photos: ReponsePhoto[];
  numero: number;
  onNumero: (numero: number) => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const total = photos.length;
  return (
    <Modal
      animationType="fade"
      onRequestClose={onFermer}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
    >
      <View accessibilityViewIsModal style={styles.fond}>
        <Pages
          total={total}
          numero={numero}
          onNumero={onNumero}
          largeur={width}
          commandes={{ ...styles.commandesCentrees, bottom: bottom + espaces.l }}
        >
          {photos.map((photo, i) => (
            // Pincer pour zoomer : iPhone seulement, Android ignore ces réglages.
            <ScrollView
              key={photo.id}
              style={{ width, height }}
              maximumZoomScale={4}
              centerContent
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <Photo
                entiere
                adresse={photo.url}
                description={t('vehicule.photo', { numero: i + 1, total })}
                style={{ width, height, backgroundColor: 'transparent' }}
              />
            </ScrollView>
          ))}
        </Pages>
        <BoutonIcone
          icone="fermer"
          libelle={t('commun.fermer')}
          onPress={onFermer}
          style={{ position: 'absolute', top: top + espaces.m, right: espaces.l }}
        />
      </View>
    </Modal>
  );
}

/** Pages à faire glisser, ou à parcourir avec les flèches. */
function Pages({
  total,
  numero,
  onNumero,
  largeur,
  commandes,
  children,
}: {
  total: number;
  numero: number;
  onNumero: (numero: number) => void;
  largeur: number;
  commandes: ViewStyle;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const aller = (vers: number) => {
    onNumero(vers);
    defilement.current?.scrollTo({ x: vers * largeur, animated: true });
  };
  return (
    <>
      <ScrollView
        ref={defilement}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        // À l'ouverture et quand l'écran tourne, la même photo reste en place.
        onContentSizeChange={() =>
          defilement.current?.scrollTo({ x: numero * largeur, animated: false })
        }
        scrollEventThrottle={100}
        onScroll={(e) => {
          const { contentOffset, layoutMeasurement } = e.nativeEvent;
          // Pendant un changement de taille, la position ne correspond à aucune page.
          if (largeur === 0 || Math.abs(layoutMeasurement.width - largeur) > 1) return;
          const page = Math.round(contentOffset.x / largeur);
          if (page >= 0 && page < total) onNumero(page);
        }}
      >
        {children}
      </ScrollView>
      {total > 1 && (
        <View style={[styles.barre, commandes]}>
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
    </>
  );
}

const styles = StyleSheet.create({
  cadre: { overflow: 'hidden', borderRadius: rayons.carte, backgroundColor: couleurs.bleu50 },
  photo: { aspectRatio: 16 / 10 },
  fond: { flex: 1, backgroundColor: 'black' },
  barre: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.s,
    padding: espaces.xs,
    borderRadius: rayons.pastille,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  commandes: { right: espaces.s, bottom: espaces.s },
  commandesCentrees: { alignSelf: 'center' },
  compteur: { minWidth: 36, textAlign: 'center' },
});
