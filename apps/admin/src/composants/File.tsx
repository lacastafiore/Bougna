import type { ReponsePaginee } from '@bougna/shared';
import { seuils } from '@bougna/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Filtre } from '@/outils/filtre';
import { Chargement, EtatErreur } from './Elements';
import { Icone } from './Icone';

interface Props<S extends string, T> {
  titre: string;
  sousTitre: string;
  statuts: readonly S[];
  libelle: (statut: S) => string;
  vide: string;
  filtre: Filtre<S>;
  modifier: (changement: Partial<Filtre<S>>) => void;
  liste: UseQueryResult<ReponsePaginee<T>>;
  identifier: (element: T) => string;
  ligne: (element: T) => ReactNode;
  detail: (id: string) => ReactNode;
}

/** File de dossiers : la liste à gauche, le dossier ouvert à droite (maquettes). */
export function File<S extends string, T>(props: Props<S, T>) {
  const { t } = useTranslation();
  const { filtre, modifier, liste, identifier } = props;
  const { data, meta } = liste.data ?? {};
  const pages = meta && Math.max(1, Math.ceil(meta.total / meta.limit));

  // La dernière décision d'une page la vide : on revient à une page qui existe.
  const depassee = pages !== undefined && !liste.isPlaceholderData && filtre.page > pages;
  useEffect(() => {
    if (depassee) modifier({ page: pages });
  });

  // Sous 1024 px, le dossier remplace la liste : il s'ouvre par le haut.
  const { dossier } = filtre;
  useEffect(() => {
    if (dossier && window.innerWidth < seuils.bureau) window.scrollTo(0, 0);
  }, [dossier]);

  return (
    <>
      <header className="entete">
        <h1>{props.titre}</h1>
        <p className="discret">{props.sousTitre}</p>
      </header>
      <div className={filtre.dossier ? 'file ouverte' : 'file'}>
        <div className="file-liste">
          <div className="puces" role="group" aria-label={t('liste.filtres')}>
            {props.statuts.map((statut) => (
              <button
                key={statut}
                type="button"
                aria-pressed={statut === filtre.statut}
                onClick={() => modifier({ statut, page: 1, dossier: null })}
              >
                {props.libelle(statut)}
              </button>
            ))}
          </div>
          {liste.isPending ? (
            <Chargement />
          ) : !data ? (
            <EtatErreur erreur={liste.error} reessayer={() => void liste.refetch()} />
          ) : data.length === 0 ? (
            <p className="etat">{props.vide}</p>
          ) : (
            <ul className="lignes">
              {data.map((element) => {
                const id = identifier(element);
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-current={id === filtre.dossier}
                      onClick={() => id !== filtre.dossier && modifier({ dossier: id })}
                    >
                      {props.ligne(element)}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {pages !== undefined && pages > 1 && (
            <div className="pagination">
              <button
                type="button"
                className="bouton"
                disabled={filtre.page <= 1}
                onClick={() => modifier({ page: filtre.page - 1, dossier: null })}
              >
                {t('commun.precedent')}
              </button>
              <span>{t('commun.page', { page: filtre.page, pages })}</span>
              <button
                type="button"
                className="bouton"
                disabled={filtre.page >= pages}
                onClick={() => modifier({ page: filtre.page + 1, dossier: null })}
              >
                {t('commun.suivant')}
              </button>
            </div>
          )}
        </div>
        <div className="file-detail">
          {filtre.dossier ? (
            <>
              <button type="button" className="retour" onClick={() => modifier({ dossier: null })}>
                <Icone nom="retour" />
                {t('commun.retourListe')}
              </button>
              {props.detail(filtre.dossier)}
            </>
          ) : (
            <p className="carte etat">{t('liste.aucunChoisi')}</p>
          )}
        </div>
      </div>
    </>
  );
}
