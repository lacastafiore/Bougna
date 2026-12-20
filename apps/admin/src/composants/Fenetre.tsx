import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { estPerimee } from '@/api/client';
import { messageErreur } from '@/outils/messages';
import { Bandeau } from './Elements';

interface Props {
  titre: string;
  texte?: ReactNode;
  valider: string;
  ton?: 'principal' | 'ok' | 'danger';
  enCours: boolean;
  erreur: unknown;
  envoyer: (champs: FormData) => void;
  fermer: () => void;
  children?: ReactNode;
}

/** Fenêtre de saisie ou de confirmation. Elle reste ouverte pendant l'envoi. */
export function Fenetre(props: Props) {
  const { titre, texte, valider, ton = 'principal', enCours, erreur, envoyer, fermer } = props;
  const { t } = useTranslation();
  const dialogue = useRef<HTMLDialogElement>(null);
  const idTitre = useId();
  useEffect(() => dialogue.current?.showModal(), []);
  // Ce qui est affiché derrière est déjà à jour : à revoir avant de recommencer.
  const perimee = ton !== 'principal' && estPerimee(erreur);
  return (
    <dialog
      ref={dialogue}
      className="dialogue"
      aria-labelledby={idTitre}
      onCancel={(evenement) => {
        if (enCours) evenement.preventDefault();
      }}
      onClose={fermer}
    >
      <form
        noValidate
        onSubmit={(evenement) => {
          evenement.preventDefault();
          if (!enCours) envoyer(new FormData(evenement.currentTarget));
        }}
      >
        <h2 id={idTitre}>{titre}</h2>
        {texte && <p>{texte}</p>}
        {props.children}
        {erreur != null && <Bandeau ton="rouge">{messageErreur(erreur)}</Bandeau>}
        <div className="actions">
          {/* « Annuler » à côté de « Annuler la réservation » prêterait à confusion. */}
          <button type="button" className="bouton" onClick={fermer} disabled={enCours}>
            {t(
              perimee ? 'commun.revoir' : ton === 'principal' ? 'commun.annuler' : 'commun.fermer',
            )}
          </button>
          {!perimee && (
            <button type="submit" className={`bouton ${ton}`} disabled={enCours}>
              {enCours ? t('commun.chargement') : valider}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
