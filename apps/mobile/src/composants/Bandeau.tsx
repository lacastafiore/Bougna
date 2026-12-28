import { couleurs, espaces, rayons } from '@bougna/ui';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { messageErreur } from '@/outils/messages';
import { Icone, type NomIcone } from './Icone';
import { Texte } from './Texte';
import { TexteRepliable } from './TexteRepliable';

type Couleur = keyof typeof couleurs;

const TONS = {
  succes: { fond: 'vert50', trait: 'vert700', icone: 'valide' },
  attente: { fond: 'ambre50', trait: 'ambre700', icone: 'attente' },
  /** À ne pas manquer avant de continuer : argent, engagement, défaut. */
  attention: { fond: 'ambre50', trait: 'ambre700', icone: 'alerte' },
  erreur: { fond: 'rouge50', trait: 'rouge700', icone: 'alerte' },
  info: { fond: 'bleu50', trait: 'bleu700', icone: 'info' },
} as const satisfies Record<string, { fond: Couleur; trait: Couleur; icone: NomIcone }>;

export type Ton = keyof typeof TONS;

export function Bandeau({
  ton,
  titre,
  repliable = false,
  children,
}: {
  ton: Ton;
  titre?: string;
  /** Un long texte tient sur deux lignes, avec « Voir plus ». */
  repliable?: boolean;
  children?: ReactNode;
}) {
  const { fond, trait, icone } = TONS[ton];
  return (
    <View
      accessibilityRole={ton === 'erreur' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[
        styles.cadre,
        { backgroundColor: couleurs[fond] },
        ton === 'attention' && styles.attention,
      ]}
    >
      <Icone nom={icone} taille={ton === 'attention' ? 26 : 22} couleur={couleurs[trait]} />
      <View style={styles.textes}>
        {titre !== undefined && (
          <Texte variante="fort" couleur={ton === 'attention' ? 'ambre700' : undefined}>
            {titre}
          </Texte>
        )}
        {repliable && typeof children === 'string' ? (
          <TexteRepliable>{children}</TexteRepliable>
        ) : (
          children !== undefined && <Texte couleur="encre900">{children}</Texte>
        )}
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
  attention: {
    borderWidth: 1,
    borderLeftWidth: 6,
    borderColor: couleurs.ambre500,
  },
  textes: { flex: 1, gap: 2 },
});
