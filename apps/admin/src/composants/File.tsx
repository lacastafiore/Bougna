import type { ReponsePaginee } from '@bougna/shared';
import { seuils } from '@bougna/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Filtre } from '@/outils/filtre';
import { Chargement, EtatErreur } from './Elements';
import { Icone } from './Icone';
import { nombreDePages, Pagination, Puces } from './Liste';

/** Filtre par pastilles, ou filtres propres à l'écran dans « outils ». */
type Filtres<S extends string> =
  | { statuts: readonly S[]; libelle: (statut: S) => string; outils?: undefined }
  | { statuts?: undefined; outils: ReactNode };

type Props<S extends string, T> = Filtres<S> & {
  titre: string;
  sousTitre: string;
  /** Affiché entre le titre et la liste. */
  resume?: ReactNode;
  vide: string;
  filtre: Filtre<S>;
  modifier: (changement: Partial<Filtre<S>>) => void;
  liste: UseQueryResult<ReponsePaginee<T>>;
  identifier: (element: T) => string;
  ligne: (element: T) => ReactNode;
  detail: (id: string) => ReactNode;
};

/** File de dossiers : la liste à gauche, le dossier ouvert à droite (maquettes). */
export function File<S extends string, T>(props: Props<S, T>) {
  const { t } = useTranslation();
  const { filtre, modifier, liste, identifier } = props;
  const { data, meta } = liste.data ?? {};
  const pages = meta && nombreDePages(meta);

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
      {props.resume}
      <div className={filtre.dossier ? 'file ouverte' : 'file'}>
        <div className="file-liste">
          {props.outils}
          {props.statuts && (
            <Puces
              valeurs={props.statuts}
              choisie={filtre.statut}
              libelle={props.libelle}
              choisir={(statut) => modifier({ statut, page: 1, dossier: null })}
            />
          )}
          {liste.isPending ? (
            <Chargement />
          ) : !data ? (
            <EtatErreur erreur={liste.error} reessayer={() => void liste.refetch()} />
          ) : data.length === 0 ? (
            <p className="etat">{props.vide}</p>
          ) : (
            <ul className="lignes">
              {data.map((element, rang) => {
                const id = identifier(element);
                return (
                  // Deux messages signalés peuvent ouvrir la même conversation.
                  <li key={`${id}-${rang}`}>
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
          <Pagination
            page={filtre.page}
            pages={pages ?? 1}
            aller={(page) => modifier({ page, dossier: null })}
          />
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
