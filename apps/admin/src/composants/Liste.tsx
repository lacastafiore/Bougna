import { useTranslation } from 'react-i18next';

/** Filtre par statut, sous forme de pastilles. */
export function Puces<S extends string>({
  valeurs,
  choisie,
  libelle,
  nombre,
  choisir,
}: {
  valeurs: readonly S[];
  choisie: S;
  libelle: (valeur: S) => string;
  /** Ce qui reste à traiter dans ce filtre ; rien n'est affiché à zéro. */
  nombre?: (valeur: S) => number | undefined;
  choisir: (valeur: S) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="puces" role="group" aria-label={t('liste.filtres')}>
      {valeurs.map((valeur) => (
        <button
          key={valeur}
          type="button"
          aria-pressed={valeur === choisie}
          onClick={() => choisir(valeur)}
        >
          {libelle(valeur)}
          {!!nombre?.(valeur) && (
            <span
              className="puce-nombre"
              title={t('navigation.aTraiter', { nombre: nombre(valeur) })}
            >
              {nombre(valeur)}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export const nombreDePages = ({ total, limit }: { total: number; limit: number }) =>
  Math.max(1, Math.ceil(total / limit));

export function Pagination({
  page,
  pages,
  aller,
}: {
  page: number;
  pages: number;
  aller: (page: number) => void;
}) {
  const { t } = useTranslation();
  if (pages <= 1) return null;
  return (
    <div className="pagination">
      <button type="button" className="bouton" disabled={page <= 1} onClick={() => aller(page - 1)}>
        {t('commun.precedent')}
      </button>
      <span>{t('commun.page', { page, pages })}</span>
      <button
        type="button"
        className="bouton"
        disabled={page >= pages}
        onClick={() => aller(page + 1)}
      >
        {t('commun.suivant')}
      </button>
    </div>
  );
}
