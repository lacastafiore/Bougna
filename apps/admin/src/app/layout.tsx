import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { couleurs, polices } from '@bougna/ui';

export const metadata: Metadata = {
  title: 'Bougna — Back-office',
  description: 'Administration de la plateforme Bougna',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          background: couleurs.papier,
          color: couleurs.encre900,
          fontFamily: `${polices.texte}, system-ui, sans-serif`,
        }}
      >
        {children}
      </body>
    </html>
  );
}
