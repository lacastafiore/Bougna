import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { couleurs, logo } from '@bougna/ui';
import NetInfo from '@react-native-community/netinfo';
import { focusManager, onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, View } from 'react-native';
import { clientRequetes } from '@/api';
import { ErreurReseau } from '@/api/erreurs';
import { demarrerSession, useSession } from '@/api/session';
import { BandeauxGlobaux } from '@/composants/BandeauxGlobaux';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur } from '@/composants/Etats';
import { Logo } from '@/composants/Logo';
import { EST_WEB } from '@/outils/config';
import '@/i18n';

void SplashScreen.preventAutoHideAsync();

const SANS_RESEAU = new ErreurReseau();

export default function MiseEnPageRacine() {
  const { t } = useTranslation();
  const statut = useSession((s) => s.statut);
  const [policesPretes, erreurPolices] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_700Bold,
    Manrope_800ExtraBold,
  });
  // Une police absente ne bloque pas l'application : celle du système la remplace.
  const pret = (policesPretes || erreurPolices !== null) && statut !== 'chargement';

  useEffect(() => void demarrerSession(), []);
  useEffect(() => {
    if (pret) SplashScreen.hide();
  }, [pret]);
  useEffect(() => {
    // Le navigateur le fait seul. Sur téléphone, revenir dans l'application ou
    // retrouver le réseau actualise les données.
    if (EST_WEB) return;
    onlineManager.setEventListener((signaler) =>
      NetInfo.addEventListener(({ isConnected }) => signaler(isConnected !== false)),
    );
    const abonnement = AppState.addEventListener('change', (etat) =>
      focusManager.setFocused(etat === 'active'),
    );
    return () => abonnement.remove();
  }, []);

  if (!pret) {
    // Même image que l'écran de démarrage (app.json), que le navigateur n'a pas.
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: couleurs.papier,
        }}
      >
        <Logo hauteur={180 / logo.proportion} />
      </View>
    );
  }
  return (
    <QueryClientProvider client={clientRequetes}>
      <StatusBar style="dark" />
      {statut === 'injoignable' ? (
        <Ecran>
          <EtatErreur erreur={SANS_RESEAU} reessayer={() => void demarrerSession()} />
        </Ecran>
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: couleurs.papier },
          }}
        >
          <Stack.Screen name="(onglets)" options={{ title: 'Bougna' }} />
          <Stack.Screen name="connexion" options={{ title: t('connexion.titre') }} />
          <Stack.Screen name="inscription" options={{ title: t('inscription.titre') }} />
          <Stack.Screen name="verification" options={{ title: t('verification.titre') }} />
          <Stack.Screen name="mot-de-passe-oublie" options={{ title: t('oubli.titre') }} />
          <Stack.Screen name="cgu" options={{ title: t('cgu.titre') }} />
        </Stack>
      )}
      <BandeauxGlobaux />
    </QueryClientProvider>
  );
}
