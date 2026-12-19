import { CIBLE_TACTILE, couleurs, espaces } from '@bougna/ui';
import { type Href, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EST_WEB } from '@/outils/config';
import { Icone } from './Icone';
import { Texte } from './Texte';

/** Page défilante : marges, zones sûres, clavier et titre communs. */
export function Ecran({
  titre,
  retour,
  largeur = 560,
  children,
}: {
  titre?: string;
  /** Page où revenir quand il n'y a pas d'historique (lien ouvert directement). */
  retour?: Href;
  largeur?: number;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      // Android aussi : l'affichage bord à bord n'y réduit plus la fenêtre.
      behavior={EST_WEB ? undefined : 'padding'}
      style={styles.page}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.contenu,
          { paddingTop: top + espaces.l, paddingBottom: bottom + espaces.xxl },
        ]}
      >
        <View style={[styles.colonne, { maxWidth: largeur }]}>
          {(titre !== undefined || retour !== undefined) && (
            <View style={styles.entete}>
              {retour !== undefined && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('commun.retour')}
                  onPress={() => (router.canGoBack() ? router.back() : router.replace(retour))}
                  style={styles.retour}
                >
                  <Icone nom="retour" couleur={couleurs.bleu700} />
                </Pressable>
              )}
              <Texte variante="titre" style={{ flex: 1 }}>
                {titre}
              </Texte>
            </View>
          )}
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.papier },
  contenu: { flexGrow: 1, paddingHorizontal: espaces.l, alignItems: 'center' },
  colonne: { width: '100%', gap: espaces.l },
  entete: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, minHeight: CIBLE_TACTILE },
  retour: {
    width: CIBLE_TACTILE,
    height: CIBLE_TACTILE,
    borderRadius: CIBLE_TACTILE / 2,
    backgroundColor: couleurs.bleu50,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
