import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { messageErreur } from '@/outils/messages';

export type Ton = 'bleu' | 'vert' | 'ambre' | 'rouge' | 'gris';

export function Badge({ ton, children }: { ton: Ton; children: ReactNode }) {
  return <span className={`badge ${ton}`}>{children}</span>;
}

export function Bandeau({ ton, children }: { ton: Ton; children: ReactNode }) {
  return (
    <div className={`bandeau ${ton}`} role={ton === 'rouge' ? 'alert' : undefined}>
      {children}
    </div>
  );
}

export function Chargement() {
  const { t } = useTranslation();
  return (
    <p className="etat" role="status">
      {t('commun.chargement')}
    </p>
  );
}

export function EtatErreur({ erreur, reessayer }: { erreur: unknown; reessayer: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="etat" role="alert">
      <p>{messageErreur(erreur)}</p>
      <button type="button" className="bouton" onClick={reessayer}>
        {t('commun.reessayer')}
      </button>
    </div>
  );
}

/** Tableau à deux colonnes : libellé et valeur. */
export function Informations({ lignes }: { lignes: [string, ReactNode][] }) {
  return (
    <dl className="informations">
      {lignes.map(([libelle, valeur]) => (
        <div key={libelle}>
          <dt>{libelle}</dt>
          <dd>{valeur}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="section">
      <h3>{titre}</h3>
      {children}
    </section>
  );
}
