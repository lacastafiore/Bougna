import type { ReactNode } from 'react';
import { useSession } from '@/api/session';
import { useFormat } from '@/outils/ecran';
import { Ecran } from './Ecran';

/** Sous-page du profil. Sur grand écran, la liste à gauche remplace le retour. */
export function PageProfil({ titre, children }: { titre: string; children: ReactNode }) {
  const connecte = useSession((s) => s.statut === 'connecte');
  const mobile = useFormat() === 'mobile';
  if (!connecte) return null;
  return (
    <Ecran titre={titre} retour={mobile ? '/profil' : undefined}>
      {children}
    </Ecran>
  );
}
