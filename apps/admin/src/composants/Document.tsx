import type { ReponseDocument, StatutDocument } from '@bougna/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { estPdf, formaterJour } from '@/outils/formats';
import { Badge, type Ton } from './Elements';

const TONS: Record<StatutDocument, Ton> = {
  EN_ATTENTE: 'ambre',
  VALIDE: 'vert',
  REJETE: 'rouge',
  EXPIRE: 'gris',
};

interface Props {
  document: ReponseDocument;
  /** Décisions possibles sur ce document seul. */
  children?: ReactNode;
}

/** Document privé, lu par un lien signé de courte durée (US-ADM-01). */
export function Document({ document, children }: Props) {
  const { t } = useTranslation();
  const { type, statut, url, dateExpiration, deposeLe, motifRejet } = document;
  const [ouvert, setOuvert] = useState(statut === 'EN_ATTENTE');
  // Un lien actualisé efface l'échec du précédent.
  const [echec, setEchec] = useState<string>();
  const nom = t(`document.types.${type}`);
  return (
    <details
      className="document"
      open={ouvert}
      onToggle={(evenement) => setOuvert(evenement.currentTarget.open)}
    >
      <summary>
        <span>
          <b>{nom}</b>
          <small>
            {dateExpiration
              ? t('document.expire', { date: formaterJour(dateExpiration) })
              : t('document.sansExpiration')}
            {' · '}
            {t('document.depose', { date: formaterJour(deposeLe) })}
          </small>
        </span>
        <Badge ton={TONS[statut]}>{t(`document.statuts.${statut}`)}</Badge>
      </summary>
      {ouvert && (
        <div className="document-corps">
          {motifRejet && <p>{t('document.motifRejet', { motif: motifRejet })}</p>}
          {echec === url ? (
            <p className="discret">{t('document.lienExpire')}</p>
          ) : estPdf(url) ? (
            <iframe src={`${url}#navpanes=0`} title={nom} referrerPolicy="no-referrer" />
          ) : (
            <img src={url} alt={nom} onError={() => setEchec(url)} />
          )}
          <a href={url} target="_blank" rel="noreferrer">
            {t('document.ouvrir')}
          </a>
          {children}
        </div>
      )}
    </details>
  );
}

export function ActualiserLiens({ actualiser }: { actualiser: () => void }) {
  const { t } = useTranslation();
  return (
    <p className="discret">
      {t('document.liens')}{' '}
      <button type="button" className="lien" onClick={actualiser}>
        {t('document.actualiser')}
      </button>
    </p>
  );
}
