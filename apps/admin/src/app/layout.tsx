import type { Metadata } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { couleurs } from '@bougna/ui';
import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import { Cadre } from '@/composants/Cadre';
import './global.css';

export const metadata: Metadata = {
  title: 'Bougna — Back-office',
  description: 'Administration de la plateforme Bougna',
  robots: { index: false, follow: false },
};

/** Couleurs du design system, utilisables dans global.css : var(--bleu600). */
const variables = Object.fromEntries(
  Object.entries(couleurs).map(([nom, valeur]) => [`--${nom}`, valeur]),
) as CSSProperties;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" style={variables}>
      <body>
        <Cadre>{children}</Cadre>
      </body>
    </html>
  );
}
