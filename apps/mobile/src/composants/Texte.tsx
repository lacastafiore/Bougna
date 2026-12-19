import { couleurs } from '@bougna/ui';
import { StyleSheet, Text, type TextProps } from 'react-native';

/** Une graisse = une police : React Native ne les déduit pas. */
export const familles = {
  titre: 'Manrope_800ExtraBold',
  normal: 'Inter_400Regular',
  moyen: 'Inter_500Medium',
  fort: 'Inter_700Bold',
} as const;

export interface TexteProps extends TextProps {
  variante?: 'titre' | 'sousTitre' | 'corps' | 'fort' | 'petit' | 'etiquette';
  couleur?: keyof typeof couleurs;
}

export function Texte({ variante = 'corps', couleur, style, ...autres }: TexteProps) {
  const titre = variante === 'titre' || variante === 'sousTitre';
  return (
    <Text
      accessibilityRole={titre ? 'header' : undefined}
      {...autres}
      style={[styles[variante], couleur && { color: couleurs[couleur] }, style]}
    />
  );
}

const styles = StyleSheet.create({
  titre: { fontFamily: familles.titre, fontSize: 22, lineHeight: 28, color: couleurs.encre900 },
  sousTitre: { fontFamily: familles.titre, fontSize: 17, lineHeight: 24, color: couleurs.encre900 },
  corps: { fontFamily: familles.normal, fontSize: 15, lineHeight: 22, color: couleurs.encre700 },
  fort: { fontFamily: familles.fort, fontSize: 15, lineHeight: 22, color: couleurs.encre900 },
  petit: { fontFamily: familles.moyen, fontSize: 13, lineHeight: 18, color: couleurs.encre500 },
  etiquette: {
    fontFamily: familles.fort,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: couleurs.encre500,
  },
});
