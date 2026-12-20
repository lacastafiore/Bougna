import type { ComponentProps } from 'react';

interface Props extends Omit<ComponentProps<'input'>, 'id' | 'name'> {
  nom: string;
  libelle: string;
  aide?: string;
  erreur?: string;
}

/** Champ de saisie avec son libellé, son aide et son erreur, lus ensemble par un lecteur d'écran. */
export function Champ({ nom, libelle, aide, erreur, ...saisie }: Props) {
  const decrit = [aide && `${nom}-aide`, erreur && `${nom}-erreur`].filter(Boolean).join(' ');
  return (
    <div className="champ">
      <label htmlFor={nom}>{libelle}</label>
      <input
        id={nom}
        name={nom}
        aria-invalid={!!erreur}
        aria-describedby={decrit || undefined}
        {...saisie}
      />
      {aide && (
        <p id={`${nom}-aide`} className="discret">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${nom}-erreur`} className="champ-erreur">
          {erreur}
        </p>
      )}
    </div>
  );
}
