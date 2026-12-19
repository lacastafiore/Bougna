import { useEffect } from 'react';
import { create } from 'zustand';

const DUREE_MS = 5_000;
const useAnnonce = create<{ texte: string | null; numero: number }>(() => ({
  texte: null,
  numero: 0,
}));

/** Confirme une action, aussi aux lecteurs d'écran. */
export const annoncer = (texte: string) =>
  useAnnonce.setState(({ numero }) => ({ texte, numero: numero + 1 }));

export function Annonces() {
  const { texte, numero } = useAnnonce();
  useEffect(() => {
    if (!texte) return;
    const minuteur = setTimeout(() => useAnnonce.setState({ texte: null }), DUREE_MS);
    return () => clearTimeout(minuteur);
  }, [texte, numero]);
  return (
    <div role="status" className="annonces">
      {texte && <p key={numero}>{texte}</p>}
    </div>
  );
}
