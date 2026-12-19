import { couleurs, espaces, rayons } from '@bougna/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EST_WEB } from '@/outils/config';
import { useFormat } from '@/outils/ecran';
import { BoutonIcone } from './BoutonIcone';
import { Texte } from './Texte';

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
        style={[styles.fond, { paddingTop: top + espaces.xl }, !mobile && styles.centre]}
      >
        <Pressable
          aria-hidden
          importantForAccessibility="no"
          tabIndex={-1}
          style={StyleSheet.absoluteFill}
          onPress={onFermer}
        />
        <View
          accessibilityViewIsModal
          style={[styles.feuille, mobile ? { paddingBottom: bottom + espaces.m } : styles.fenetre]}
        >
          <View style={styles.entete}>
            <Texte variante="sousTitre" style={{ flex: 1 }}>
              {titre}
            </Texte>
            <BoutonIcone icone="fermer" libelle={t('commun.fermer')} onPress={onFermer} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ flexShrink: 1 }}
            contentContainerStyle={styles.contenu}
          >
            {children}
          </ScrollView>
          {pied !== undefined && <View style={styles.pied}>{pied}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(36,30,28,0.45)' },
  centre: { justifyContent: 'center', alignItems: 'center', paddingBottom: espaces.xl },
  feuille: {
    flexShrink: 1,
    backgroundColor: couleurs.papier,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  fenetre: { width: 480, borderRadius: rayons.carte, paddingBottom: espaces.s },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: espaces.l,
    paddingTop: espaces.l,
    paddingBottom: espaces.s,
  },
  contenu: { padding: espaces.l, gap: espaces.l },
  pied: {
    paddingHorizontal: espaces.l,
    paddingTop: espaces.m,
    gap: espaces.s,
    borderTopWidth: 1,
    borderTopColor: couleurs.trait,
  },
});
