import {
  type ComponentRef,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from 'react';
import { View } from 'react-native';

/** Fait défiler la page jusqu'à un élément. Fourni par « Ecran ». */
export const Defilement = createContext<(element: ComponentRef<typeof View>) => void>(() => {});

/**
 * Amène son contenu à l'écran à chaque fois que « demande » augmente : une erreur
 * loin du bouton touché passerait sinon pour un bouton qui ne marche pas.
 */
export function AMontrer({ demande, children }: { demande: number; children: ReactNode }) {
  const element = useRef<ComponentRef<typeof View>>(null);
  const montrer = useContext(Defilement);
  useEffect(() => {
    if (demande > 0 && element.current) montrer(element.current);
  }, [demande, montrer]);
  return (
    // Android retire de l'arbre une vue sans style, qui n'aurait alors pas de position.
    <View ref={element} collapsable={false}>
      {children}
    </View>
  );
}
