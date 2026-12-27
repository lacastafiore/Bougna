import { schemaMotif } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Decision as Demande, type DomaineDecision, useDecision } from '@/api/requetes';
import { annoncer } from './Annonces';
import { Champ } from './Champ';
import { Fenetre } from './Fenetre';

export interface Proposition extends Demande {
  titre: string;
  texte: string;
  /** Confirmation affichée ensuite. Elle peut dépendre de la réponse de l'API. */
  fait: string | ((reponse: unknown) => string);
  ton: 'ok' | 'danger';
  /** Absent : aucun motif. Sinon, qui le lira : « interne », personne hors de Bougna. */
  motif?: 'loueur' | 'auteur' | 'parties' | 'interne';
  /** Nom du motif attendu par l'API, s'il n'est pas « motif ». */
  champMotif?: string;
  /** Demande la part rendue au client, en pourcentage. */
  remboursement?: boolean;
}

interface Props {
  domaine: DomaineDecision;
  /** Absent quand la décision crée un dossier (versement). */
  id?: string;
  proposition: Proposition;
  fermer: () => void;
}

const AIDES = {
  loueur: 'decision.motifAide',
  auteur: 'decision.motifAuteur',
  parties: 'decision.motifParties',
  interne: 'decision.motifInterne',
} as const;

/** Une décision est notifiée ou engage de l'argent : elle se confirme toujours. */
export function Decision({ domaine, id, proposition, fermer }: Props) {
  const { t } = useTranslation();
  // Le dossier est relu après la décision : la fenêtre garde ce que l'agent a choisi.
  const [choix] = useState(proposition);
  const {
    titre,
    texte,
    fait,
    ton,
    motif,
    champMotif = 'motif',
    remboursement,
    action,
    corps,
  } = choix;
  const [erreurs, setErreurs] = useState<{ motif?: string; part?: string }>({});
  const decision = useDecision(domaine, id);

  function confirmer(champs: FormData) {
    const lu = motif && schemaMotif.safeParse(champs.get('motif'));
    const saisie = String(champs.get('part') ?? '').trim();
    const part = /^\d{1,3}$/.test(saisie) && Number(saisie) <= 100 ? Number(saisie) : undefined;
    const invalides = {
      motif: lu ? lu.error?.issues[0]?.message : undefined,
      part: remboursement && part === undefined ? t('decision.partInvalide') : undefined,
    };
    setErreurs(invalides);
    if (invalides.motif || invalides.part) return;
    const ajouts = {
      ...(lu ? { [champMotif]: lu.data } : {}),
      ...(remboursement ? { remboursementPct: part } : {}),
    };
    decision.mutate(
      { action, corps: corps || lu || remboursement ? { ...corps, ...ajouts } : undefined },
      {
        onSuccess: (reponse) => {
          annoncer(typeof fait === 'string' ? fait : fait(reponse));
          fermer();
        },
      },
    );
  }

  return (
    <Fenetre
      titre={titre}
      texte={texte}
      valider={titre}
      ton={ton}
      enCours={decision.isPending}
      erreur={decision.error}
      envoyer={confirmer}
      fermer={fermer}
    >
      {remboursement && (
        <Champ
          nom="part"
          libelle={t('decision.part')}
          aide={t('decision.partAide')}
          erreur={erreurs.part}
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          defaultValue="100"
        />
      )}
      {motif && (
        <div className="champ">
          <label htmlFor="motif">{t('decision.motif')}</label>
          <textarea
            id="motif"
            name="motif"
            rows={4}
            maxLength={500}
            aria-invalid={!!erreurs.motif}
            aria-describedby={erreurs.motif ? 'motif-aide motif-erreur' : 'motif-aide'}
          />
          <p id="motif-aide" className="discret">
            {t(AIDES[motif])}
          </p>
          {erreurs.motif && (
            <p id="motif-erreur" className="champ-erreur">
              {erreurs.motif}
            </p>
          )}
        </div>
      )}
    </Fenetre>
  );
}
