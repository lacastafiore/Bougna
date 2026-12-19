import { couleurs } from '@bougna/ui';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Texte } from './Texte';

/** Roue et nom, comme dans les maquettes. */
export function Logo({ clair, sansNom }: { clair?: boolean; sansNom?: boolean }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Bougna"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
    >
      <Svg width={26} height={26} viewBox="0 0 22 22" aria-hidden>
        <Circle cx="11" cy="11" r="11" fill={couleurs.bleu500} />
        <Circle cx="11" cy="11" r="5" fill="none" stroke="#fff" strokeWidth="2" />
        <Circle cx="11" cy="11" r="2" fill="#fff" />
      </Svg>
      {!sansNom && (
        <Texte variante="sousTitre" accessibilityRole="none" couleur={clair ? 'carte' : 'encre900'}>
          bougna
        </Texte>
      )}
    </View>
  );
}
