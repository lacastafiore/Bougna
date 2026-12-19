import { schemaMotif } from '@bougna/shared';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Decision as Demande, type Domaine, useDecision } from '@/api/requetes';
import { estPerimee } from '@/api/client';
import { messageErreur } from '@/outils/messages';
import { annoncer } from './Annonces';
import { Bandeau } from './Elements';

export interface Proposition extends Demande {
  titre: string;
  texte: string;
  /** Confirmation affichée une fois la décision enregistrée. */
  fait: string;
  ton: 'ok' | 'danger';
  /** Absent : aucun motif. « interne » : le loueur ne le reçoit pas. */
  motif?: 'loueur' | 'interne';
}

interface Props {
  domaine: Domaine;
  id: string;
  proposition: Proposition;
  fermer: () => void;
}

/** Une décision est notifiée au loueur : elle se confirme toujours, avec son motif. */
export function Decision({ domaine, id, proposition, fermer }: Props) {
  const { t } = useTranslation();
  // Le dossier est relu après la décision : la fenêtre garde ce que l'agent a choisi.
  const [{ titre, texte, fait, ton, motif, action, corps }] = useState(proposition);
  const dialogue = useRef<HTMLDialogElement>(null);
  const [invalide, setInvalide] = useState<string>();
  const decision = useDecision(domaine, id);
  // Le dossier affiché derrière est déjà à jour : l'agent doit le revoir avant de décider.
  const perimee = estPerimee(decision.error);

  useEffect(() => dialogue.current?.showModal(), []);

  function confirmer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (decision.isPending) return;
    let saisie: string | undefined;
    if (motif) {
      const lu = schemaMotif.safeParse(new FormData(evenement.currentTarget).get('motif'));
      setInvalide(lu.error?.issues[0]?.message);
      if (!lu.success) return;
      saisie = lu.data;
    }
    decision.mutate(
      { action, corps: saisie === undefined ? corps : { ...corps, motif: saisie } },
      {
        onSuccess: () => {
          annoncer(fait);
          fermer();
        },
      },
    );
  }

  return (
    <dialog
      ref={dialogue}
      className="dialogue"
      aria-labelledby="decision-titre"
      onCancel={(evenement) => {
        if (decision.isPending) evenement.preventDefault();
      }}
      onClose={fermer}
    >
      <form onSubmit={confirmer} noValidate>
        <h2 id="decision-titre">{titre}</h2>
        <p>{texte}</p>
        {motif && (
          <div className="champ">
            <label htmlFor="motif">{t('decision.motif')}</label>
            <textarea
              id="motif"
              name="motif"
              rows={4}
              maxLength={500}
              aria-invalid={!!invalide}
              aria-describedby={invalide ? 'motif-aide motif-erreur' : 'motif-aide'}
            />
            <p id="motif-aide" className="discret">
              {t(motif === 'interne' ? 'decision.motifInterne' : 'decision.motifAide')}
            </p>
            {invalide && (
              <p id="motif-erreur" className="champ-erreur">
                {invalide}
              </p>
            )}
          </div>
        )}
        {decision.isError && <Bandeau ton="rouge">{messageErreur(decision.error)}</Bandeau>}
        <div className="actions">
          <button type="button" className="bouton" onClick={fermer} disabled={decision.isPending}>
            {t(perimee ? 'commun.revoir' : 'commun.annuler')}
          </button>
          {!perimee && (
            <button type="submit" className={`bouton ${ton}`} disabled={decision.isPending}>
              {decision.isPending ? t('commun.chargement') : titre}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
