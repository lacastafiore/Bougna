import { couleurs, logo } from '@bougna/ui';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Logo de Bougna. « clair » : lettres blanches, sur fond sombre ; « sansNom » : le « b » seul. */
export function Logo({
  clair,
  sansNom,
  hauteur = 38,
}: {
  clair?: boolean;
  sansNom?: boolean;
  hauteur?: number;
}) {
  const largeur = hauteur * (sansNom ? logo.proportionSymbole : logo.proportion);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Bougna">
      <Svg
        width={largeur}
        height={hauteur}
        viewBox={sansNom ? logo.cadreSymbole : logo.cadre}
        aria-hidden
      >
        <Path d={logo.symbole} fill={logo.bleu} fillRule="evenodd" />
        {!sansNom && (
          <Path d={logo.lettres} fill={clair ? couleurs.carte : logo.encre} fillRule="evenodd" />
        )}
      </Svg>
    </View>
  );
}
