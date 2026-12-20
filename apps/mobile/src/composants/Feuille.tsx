import { couleurs, espaces, rayons } from '@bougna/ui';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EST_WEB } from '@/outils/config';
import { useFormat } from '@/outils/ecran';
import { BoutonIcone } from './BoutonIcone';
import { Texte } from './Texte';

const hauteurDe = ({ nativeEvent }: LayoutChangeEvent) => Math.ceil(nativeEvent.layout.height);

/** Fenêtre de choix : monte du bas sur mobile, centrée sur grand écran. */
export function Feuille({
  titre,
  onFermer,
  children,
  pied,
}: {
  titre: string;
  onFermer: () => void;
  children: ReactNode;
  pied?: ReactNode;
}) {
  const { t } = useTranslation();
  const { top, bottom } = useSafeAreaInsets();
  const mobile = useFormat() === 'mobile';
  const ecran = useWindowDimensions().height;
  const haut = top + espaces.xl;

  // La hauteur du contenu est calculée, et non laissée à flexShrink : sur Android,
  // celui-ci la réduisait à zéro à l'ouverture du clavier.
  const [zone, setZone] = useState<{ hauteur: number; clavier: boolean }>();
  const [entete, setEntete] = useState(0);
  const [piedHauteur, setPiedHauteur] = useState(0);
  const clavier = zone?.clavier ?? false;
  const bas = mobile ? (clavier ? 0 : bottom) + espaces.m : espaces.s;
  const libre = (zone?.hauteur ?? ecran - haut) - entete - bas;
  const hauteur = Math.max(0, libre - (pied === undefined ? 0 : piedHauteur));

  // À l'ouverture du clavier, la place diminue : le champ en cours de saisie est ramené en vue.
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const contenu = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (!clavier) return;
    const image = requestAnimationFrame(() => {
      if (!contenu.current) return;
      TextInput.State.currentlyFocusedInput()?.measureLayout(contenu.current, (_x, y) =>
        // Avec son libellé, juste au-dessus.
        defilement.current?.scrollTo({ y: Math.max(0, y - espaces.xxl), animated: false }),
      );
    });
    return () => cancelAnimationFrame(image);
  }, [clavier, hauteur]);

  return (
    <Modal
      transparent
      animationType={mobile ? 'slide' : 'fade'}
      onRequestClose={onFermer}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={EST_WEB ? undefined : 'padding'}
        style={[styles.fond, { paddingTop: haut }, !mobile && { paddingBottom: espaces.xl }]}
      >
        <Pressable
          aria-hidden
          importantForAccessibility="no"
          tabIndex={-1}
          style={StyleSheet.absoluteFill}
          onPress={onFermer}
        />
        <View
          style={[styles.zone, !mobile && styles.centre]}
          onLayout={(evenement) =>
            setZone({ hauteur: hauteurDe(evenement), clavier: Keyboard.isVisible() })
          }
        >
          <View
            accessibilityViewIsModal
            style={[styles.feuille, !mobile && styles.fenetre, { paddingBottom: bas }]}
          >
            <View style={styles.entete} onLayout={(e) => setEntete(hauteurDe(e))}>
              <Texte variante="sousTitre" style={{ flex: 1 }}>
                {titre}
              </Texte>
              <BoutonIcone icone="fermer" libelle={t('commun.fermer')} onPress={onFermer} />
            </View>
            <ScrollView
              ref={defilement}
              keyboardShouldPersistTaps="handled"
              style={[styles.defilement, { maxHeight: hauteur }]}
            >
              <View ref={contenu} collapsable={false} style={styles.contenu}>
                {children}
              </View>
            </ScrollView>
            {pied !== undefined && (
              <View style={styles.pied} onLayout={(e) => setPiedHauteur(hauteurDe(e))}>
                {pied}
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: 'rgba(36,30,28,0.45)' },
  // Laisse passer les touches vers le fond, qui ferme la feuille.
  zone: { flex: 1, justifyContent: 'flex-end', pointerEvents: 'box-none' },
  centre: { justifyContent: 'center', alignItems: 'center' },
  feuille: {
    backgroundColor: couleurs.papier,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  fenetre: { width: 480, borderRadius: rayons.carte },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: espaces.l,
    paddingTop: espaces.l,
    paddingBottom: espaces.s,
  },
  defilement: { flexGrow: 0, flexShrink: 0 },
  contenu: { padding: espaces.l, gap: espaces.l },
  pied: {
    paddingHorizontal: espaces.l,
    paddingTop: espaces.m,
    gap: espaces.s,
    borderTopWidth: 1,
    borderTopColor: couleurs.trait,
  },
});
