import { couleurs, rayons } from '@bougna/ui';
import { View } from 'react-native';
import type { TonStatut } from '@/outils/reservation';
import { Texte } from './Texte';

type Couleur = keyof typeof couleurs;

const TONS: Record<TonStatut, [fond: Couleur, texte: Couleur]> = {
  succes: ['vert50', 'vert700'],
  attente: ['ambre50', 'ambre700'],
  info: ['bleu50', 'bleu700'],
  erreur: ['rouge50', 'rouge700'],
  neutre: ['trait', 'encre700'],
};

export function Badge({ ton, texte }: { ton: TonStatut; texte: string }) {
  const [fond, couleur] = TONS[ton];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: couleurs[fond],
        borderRadius: rayons.pastille,
        paddingHorizontal: 10,
        paddingVertical: 3,
      }}
    >
      <Texte variante="petit" couleur={couleur}>
        {texte}
      </Texte>
    </View>
  );
}
