import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Icone, type NomIcone } from './Icone';
import { Texte } from './Texte';

const COULEURS_TEXTE = {
  principal: 'carte',
  secondaire: 'encre900',
  lien: 'bleu600',
  danger: 'carte',
} as const;

export function Bouton({
  titre,
  libelle,
  onPress,
  genre = 'principal',
  icone,
  enCours = false,
  desactive = false,
}: {
  titre: string;
  /** Pour les lecteurs d'écran, quand le titre seul ne dit pas de quoi il s'agit. */
  libelle?: string;
  onPress: () => void;
  genre?: keyof typeof COULEURS_TEXTE;
  icone?: NomIcone;
  /** Opération en cours : le bouton ne réagit plus, pour éviter un double envoi. */
  enCours?: boolean;
  desactive?: boolean;
}) {
  const inactif = desactive || enCours;
  const couleur = COULEURS_TEXTE[genre];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={libelle}
      accessibilityState={{ disabled: inactif, busy: enCours }}
      disabled={inactif}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[genre],
        pressed && styles.presse,
        inactif && styles.inactif,
      ]}
    >
      {enCours ? (
        <ActivityIndicator color={couleurs[couleur]} />
      ) : (
        icone && <Icone nom={icone} taille={20} couleur={couleurs[couleur]} />
      )}
      <Texte variante="fort" couleur={couleur} style={styles.texte}>
        {titre}
      </Texte>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaces.s,
    paddingHorizontal: espaces.l,
    paddingVertical: espaces.m,
    borderRadius: rayons.champ,
  },
  principal: {
    backgroundColor: couleurs.bleu600,
    boxShadow: '0 8px 20px -8px rgba(30,111,224,0.55)',
  },
  secondaire: { backgroundColor: couleurs.carte, borderWidth: 1, borderColor: couleurs.trait },
  danger: { backgroundColor: couleurs.rouge700 },
  lien: { minHeight: CIBLE_TACTILE, paddingHorizontal: espaces.s },
  presse: { opacity: 0.8 },
  inactif: { opacity: 0.55 },
  texte: { flexShrink: 1, textAlign: 'center' },
});
