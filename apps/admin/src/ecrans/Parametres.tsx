'use client';

import type { ReponseParametre } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useEnregistrerParametre, useParametres } from '@/api/administration';
import { annoncer } from '@/composants/Annonces';
import { Champ } from '@/composants/Champ';
import { Chargement, EtatErreur } from '@/composants/Elements';
import { Fenetre } from '@/composants/Fenetre';
import type { fr } from '@/i18n/fr';
import {
  ecrirePaliers,
  grouper,
  lirePaliers,
  lireSaisie,
  type Palier,
  presenterValeur,
} from '@/outils/parametres';

const POLITIQUE = 'annulation.politique';

/** Nom clair d'un réglage ; à défaut, la description enregistrée avec lui. */
function useNom() {
  const { t } = useTranslation();
  return ({ cle, description }: ReponseParametre): string =>
    t(`parametre.noms.${cle.replaceAll('.', '_') as keyof (typeof fr)['parametre']['noms']}`, {
      defaultValue: description,
    });
}

/** ADM-05 : règles de gestion modifiables (US-ADM-05). */
export function Parametres() {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useParametres();
  const nommer = useNom();
  const [choix, setChoix] = useState<ReponseParametre | null>(null);
  return (
    <>
      <header className="entete">
        <h1>{t('parametre.titre')}</h1>
        <p className="discret">{t('parametre.sousTitre')}</p>
      </header>
      <div className="page">
        {isPending ? (
          <Chargement />
        ) : !data ? (
          <EtatErreur erreur={error} reessayer={() => void refetch()} />
        ) : (
          grouper(data).map(([groupe, parametres]) => (
            <section key={groupe}>
              <h2>{t(`parametre.groupes.${groupe}`)}</h2>
              <ul className="carte page-liste">
                {parametres.map((parametre) => (
                  <li key={parametre.cle}>
                    <span className="ligne-texte">{nommer(parametre)}</span>
                    <Valeur parametre={parametre} />
                    <span className="actions">
                      <button
                        type="button"
                        className="bouton"
                        aria-label={`${t('parametre.modifier')} : ${nommer(parametre)}`}
                        onClick={() => setChoix(parametre)}
                      >
                        {t('parametre.modifier')}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
      {choix && <Formulaire parametre={choix} fermer={() => setChoix(null)} />}
    </>
  );
}

function Valeur({ parametre }: { parametre: ReponseParametre }) {
  const { t } = useTranslation();
  if (parametre.cle !== POLITIQUE) {
    return <b className="valeur">{presenterValeur(parametre) || t('parametre.vide')}</b>;
  }
  return (
    <ul className="valeur">
      {lirePaliers(parametre.valeur).map((palier) => (
        <li key={palier.heures}>{t('parametre.palier', { ...palier })}</li>
      ))}
    </ul>
  );
}

function Formulaire({ parametre, fermer }: { parametre: ReponseParametre; fermer: () => void }) {
  const { t } = useTranslation();
  const { cle, valeur, type } = parametre;
  const nommer = useNom();
  const [paliers, setPaliers] = useState(() => (cle === POLITIQUE ? lirePaliers(valeur) : null));
  const [invalide, setInvalide] = useState<string>();
  const enregistrement = useEnregistrerParametre(cle);

  function envoyer(champs: FormData) {
    const saisie = paliers ? ecrirePaliers(paliers) : String(champs.get('valeur'));
    const lue = lireSaisie(parametre, saisie);
    setInvalide(
      lue === undefined
        ? t(paliers ? 'parametre.paliersInvalides' : 'parametre.invalide')
        : undefined,
    );
    if (lue === undefined) return;
    enregistrement.mutate(lue, {
      onSuccess: () => {
        annoncer(t('parametre.enregistre'));
        fermer();
      },
    });
  }

  return (
    <Fenetre
      titre={nommer(parametre)}
      texte={t('parametre.effet')}
      valider={t('commun.enregistrer')}
      enCours={enregistrement.isPending}
      erreur={enregistrement.error}
      envoyer={envoyer}
      fermer={fermer}
    >
      {paliers ? (
        <Paliers paliers={paliers} changer={setPaliers} erreur={invalide} />
      ) : (
        <Champ
          nom="valeur"
          libelle={t('parametre.valeur')}
          aide={t(`parametre.aides.${type}`)}
          erreur={invalide}
          autoComplete="off"
          inputMode={type === 'ENTIER' ? 'numeric' : type === 'DECIMAL' ? 'decimal' : undefined}
          maxLength={2000}
          defaultValue={presenterValeur(parametre)}
        />
      )}
    </Fenetre>
  );
}

function Paliers({
  paliers,
  changer,
  erreur,
}: {
  paliers: Palier[];
  changer: (paliers: Palier[]) => void;
  erreur?: string;
}) {
  const { t } = useTranslation();
  const remplacer = (index: number, modif: Partial<Palier>) =>
    changer(paliers.map((palier, i) => (i === index ? { ...palier, ...modif } : palier)));
  return (
    <div className="paliers">
      <p className="discret">{t('parametre.paliersAide')}</p>
      {paliers.map((palier, i) => (
        <div key={i} className="palier">
          {(['heures', 'part'] as const).map((champ) => (
            <Champ
              key={champ}
              nom={`${champ}-${i}`}
              libelle={t(`parametre.${champ}`)}
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={palier[champ]}
              onChange={({ target }) => remplacer(i, { [champ]: target.value })}
            />
          ))}
          <button
            type="button"
            className="bouton"
            aria-label={t('parametre.retirerPalier', { numero: i + 1 })}
            disabled={paliers.length === 1}
            onClick={() => changer(paliers.filter((_, index) => index !== i))}
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        className="lien"
        onClick={() => changer([...paliers, { heures: '', part: '' }])}
      >
        {t('parametre.ajouterPalier')}
      </button>
      {erreur && (
        <p className="champ-erreur" role="alert">
          {erreur}
        </p>
      )}
    </div>
  );
}
