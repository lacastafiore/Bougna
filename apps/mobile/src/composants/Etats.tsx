import { couleurs, espaces, rayons } from '@bougna/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, StyleSheet, View } from 'react-native';
import { messageErreur } from '@/outils/messages';
import { Bouton } from './Bouton';
import { Icone, type NomIcone } from './Icone';
import { Texte } from './Texte';

/** Blocs gris pendant un chargement (section 17, « skeleton »). */
export function Squelette({ hauteurs = [24, 80, 80] }: { hauteurs?: number[] }) {
  const { t } = useTranslation();
  const [opacite] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const vers = (toValue: number) =>
      Animated.timing(opacite, { toValue, duration: 700, useNativeDriver: false });
    const boucle = Animated.loop(Animated.sequence([vers(1), vers(0.5)]));
    boucle.start();
    return () => boucle.stop();
  }, [opacite]);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('commun.chargement')}
      style={{ gap: espaces.m }}
    >
      {hauteurs.map((height, index) => (
        <Animated.View key={index} style={[styles.bloc, { height, opacity: opacite }]} />
      ))}
    </View>
  );
}

export function EtatVide({
  icone,
  titre,
  texte,
  children,
}: {
  icone: NomIcone;
  titre: string;
  texte?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.centre}>
      <View style={styles.rond}>
        <Icone nom={icone} taille={30} />
      </View>
      <Texte variante="sousTitre" style={styles.texteCentre}>
        {titre}
      </Texte>
      {texte !== undefined && <Texte style={styles.texteCentre}>{texte}</Texte>}
      {children !== undefined && <View style={styles.actions}>{children}</View>}
    </View>
  );
}

/** Chargement impossible, avec ou sans réseau. */
export function EtatErreur({ erreur, reessayer }: { erreur: unknown; reessayer: () => void }) {
  const { t } = useTranslation();
  return (
    <EtatVide icone="alerte" titre={t('erreurs.titre')} texte={messageErreur(erreur)}>
      <Bouton titre={t('commun.reessayer')} genre="secondaire" onPress={reessayer} />
    </EtatVide>
  );
}

const styles = StyleSheet.create({
  bloc: { borderRadius: rayons.champ, backgroundColor: couleurs.trait },
  centre: { alignItems: 'center', gap: espaces.m, paddingVertical: espaces.xxl },
  rond: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: couleurs.bleu50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texteCentre: { textAlign: 'center', maxWidth: 420 },
  actions: { width: '100%', maxWidth: 360, gap: espaces.s, marginTop: espaces.s },
});
