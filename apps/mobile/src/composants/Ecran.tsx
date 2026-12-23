import { CIBLE_TACTILE, couleurs, espaces } from '@bougna/ui';
import { type Href, useRouter } from 'expo-router';
import { type ComponentRef, type ReactNode, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EST_WEB } from '@/outils/config';
import { Defilement } from './AMontrer';
import { BoutonIcone } from './BoutonIcone';
import { Texte } from './Texte';

const MARGE_AU_DESSUS = 160;

/** Page défilante : marges, zones sûres, clavier et titre communs. */
export function Ecran({
  titre,
  retour,
  largeur = 560,
  centre = false,
  pied,
  children,
}: {
  titre?: string;
  /** Page où revenir quand il n'y a pas d'historique (lien ouvert directement), ou action. */
  retour?: Href | (() => void);
  largeur?: number;
  /** Titre centré : inscription, connexion et mot de passe. */
  centre?: boolean;
  /** Barre fixe en bas de l'écran : prix et action principale. */
  pied?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const contenu = useRef<ComponentRef<typeof View>>(null);
  const montrer = useCallback((element: ComponentRef<typeof View>) => {
    if (!contenu.current) return;
    // Un peu de la page reste visible au-dessus, pour savoir où l'on est.
    element.measureLayout(contenu.current, (_x, y) =>
      defilement.current?.scrollTo({ y: Math.max(0, y - MARGE_AU_DESSUS), animated: true }),
    );
  }, []);
  return (
    <KeyboardAvoidingView
      // Android aussi : l'affichage bord à bord n'y réduit plus la fenêtre.
      behavior={EST_WEB ? undefined : 'padding'}
      style={styles.page}
    >
      <ScrollView
        ref={defilement}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.contenu,
          { paddingTop: top + espaces.l, paddingBottom: bottom + espaces.xxl },
        ]}
      >
        <View ref={contenu} collapsable={false} style={[styles.colonne, { maxWidth: largeur }]}>
          {(titre !== undefined || retour !== undefined) && (
            <View style={styles.entete}>
              {retour !== undefined && (
                <BoutonIcone
                  icone="retour"
                  libelle={t('commun.retour')}
                  onPress={() => {
                    if (typeof retour === 'function') retour();
                    else if (router.canGoBack()) router.back();
                    else router.replace(retour);
                  }}
                />
              )}
              <Texte variante="titre" style={[styles.titre, centre && styles.centre]}>
                {titre}
              </Texte>
              {/* Même largeur que le bouton retour, pour un titre au milieu de la page. */}
              {centre && retour !== undefined && <View style={styles.contrepoids} />}
            </View>
          )}
          <Defilement value={montrer}>{children}</Defilement>
        </View>
      </ScrollView>
      {pied !== undefined && (
        <View style={[styles.pied, { paddingBottom: bottom + espaces.m }]}>{pied}</View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.papier },
  contenu: { flexGrow: 1, paddingHorizontal: espaces.l, alignItems: 'center' },
  colonne: { width: '100%', gap: espaces.l },
  entete: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, minHeight: CIBLE_TACTILE },
  titre: { flex: 1 },
  centre: { textAlign: 'center' },
  contrepoids: { width: CIBLE_TACTILE },
  pied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.m,
    paddingHorizontal: espaces.l,
    paddingTop: espaces.m,
    backgroundColor: couleurs.carte,
    borderTopWidth: 1,
    borderTopColor: couleurs.trait,
  },
});
