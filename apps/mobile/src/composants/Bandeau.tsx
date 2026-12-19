import { couleurs, espaces, rayons } from '@bougna/ui';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { messageErreur } from '@/outils/messages';
import { Icone, type NomIcone } from './Icone';
import { Texte } from './Texte';

type Couleur = keyof typeof couleurs;

const TONS = {
  succes: { fond: 'vert50', trait: 'vert700', icone: 'valide' },
  attente: { fond: 'ambre50', trait: 'ambre700', icone: 'attente' },
  erreur: { fond: 'rouge50', trait: 'rouge700', icone: 'alerte' },
  info: { fond: 'bleu50', trait: 'bleu700', icone: 'info' },
} as const satisfies Record<string, { fond: Couleur; trait: Couleur; icone: NomIcone }>;

export type Ton = keyof typeof TONS;

export function Bandeau({
  ton,
  titre,
  children,
}: {
  ton: Ton;
  titre?: string;
  children?: ReactNode;
}) {
  const { fond, trait, icone } = TONS[ton];
  return (
    <View
      accessibilityRole={ton === 'erreur' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.cadre, { backgroundColor: couleurs[fond] }]}
    >
      <Icone nom={icone} couleur={couleurs[trait]} />
      <View style={styles.textes}>
        {titre !== undefined && <Texte variante="fort">{titre}</Texte>}
        {children !== undefined && <Texte couleur="encre900">{children}</Texte>}
      </View>
    </View>
  );
}

/** Échec d'une action, affiché près du bouton. Rien si tout va bien. */
export function BandeauErreur({ erreur }: { erreur: unknown }) {
  return erreur ? <Bandeau ton="erreur">{messageErreur(erreur)}</Bandeau> : null;
}

const styles = StyleSheet.create({
  cadre: { flexDirection: 'row', gap: espaces.m, padding: espaces.m, borderRadius: rayons.champ },
  textes: { flex: 1, gap: 2 },
});
