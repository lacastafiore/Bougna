'use client';

import { LONGUEUR_MODELE, type ReponseModele, schemaModele } from '@bougna/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApercuModele, useEnregistrerModele, useModeles } from '@/api/administration';
import { annoncer } from '@/composants/Annonces';
import { Champ } from '@/composants/Champ';
import { Badge, Chargement, EtatErreur } from '@/composants/Elements';
import { Fenetre } from '@/composants/Fenetre';
import type { fr } from '@/i18n/fr';
import { estModifie, grouperModeles } from '@/outils/modeles';

/** Nom clair d'un événement ; à défaut, le titre du message. */
function useNom() {
  const { t } = useTranslation();
  return ({ evenement, titre }: ReponseModele): string =>
    t(`modele.noms.${evenement as keyof (typeof fr)['modele']['noms']}`, { defaultValue: titre });
}

/** Section 16 : textes des notifications et des emails. */
export function Modeles() {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useModeles();
  const nommer = useNom();
  const [choix, setChoix] = useState<ReponseModele | null>(null);
  return (
    <>
      <header className="entete">
        <h1>{t('modele.titre')}</h1>
        <p className="discret">{t('modele.sousTitre')}</p>
        <p className="discret">{t('modele.codes')}</p>
      </header>
      <div className="page">
        {isPending ? (
          <Chargement />
        ) : !data ? (
          <EtatErreur erreur={error} reessayer={() => void refetch()} />
        ) : (
          grouperModeles(data).map(([groupe, lignes]) => (
            <section key={groupe}>
              <h2>
                {t(`modele.groupes.${groupe as keyof (typeof fr)['modele']['groupes']}`, {
                  defaultValue: groupe,
                })}
              </h2>
              <ul className="carte page-liste modeles">
                {lignes.map((modeles) => {
                  const [premier] = modeles;
                  const nom = nommer(premier);
                  return (
                    <li key={premier.evenement}>
                      <span className="ligne-texte">
                        <b>{nom}</b>
                        <small>{premier.titre}</small>
                      </span>
                      {modeles.some(estModifie) && <Badge ton="bleu">{t('modele.modifie')}</Badge>}
                      {premier.emailObligatoire && (
                        <Badge ton="gris">{t('modele.obligatoire')}</Badge>
                      )}
                      <span className="actions">
                        {modeles.map((modele) => (
                          <button
                            key={modele.canal}
                            type="button"
                            className="bouton"
                            aria-label={`${t(`modele.${modele.canal}`)} : ${nom}`}
                            onClick={() => setChoix(modele)}
                          >
                            {t(`modele.${modele.canal}`)}
                          </button>
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
      {choix && <Formulaire modele={choix} nom={nommer(choix)} fermer={() => setChoix(null)} />}
    </>
  );
}

/** Le texte, puis son aperçu : on n'enregistre que ce qu'on a vu. */
function Formulaire({
  modele,
  nom,
  fermer,
}: {
  modele: ReponseModele;
  nom: string;
  fermer: () => void;
}) {
  const { t } = useTranslation();
  const { canal, variables, origine } = modele;
  const [texte, setTexte] = useState({ titre: modele.titre, contenu: modele.contenu });
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const zone = useRef<HTMLTextAreaElement>(null);
  const apercu = useApercuModele(modele);
  const enregistrement = useEnregistrerModele(modele);

  /** Tout changement demande un nouvel aperçu. */
  const changer = (modif: Partial<typeof texte>) => {
    setTexte((actuel) => ({ ...actuel, ...modif }));
    setErreurs({});
    apercu.reset();
    enregistrement.reset();
  };
  const ajouter = (variable: string) => {
    const champ = zone.current;
    if (!champ) return;
    champ.focus();
    champ.setRangeText(`{${variable}}`, champ.selectionStart, champ.selectionEnd, 'end');
    changer({ contenu: champ.value });
  };
  const envoyer = () => {
    const lu = schemaModele.safeParse(texte);
    setErreurs(
      Object.fromEntries(lu.error?.issues.map((i) => [String(i.path[0]), i.message]) ?? []),
    );
    if (!lu.success) return;
    if (!apercu.data) return apercu.mutate(lu.data);
    enregistrement.mutate(lu.data, {
      onSuccess: () => {
        annoncer(t('modele.enregistre'));
        fermer();
      },
    });
  };

  return (
    <Fenetre
      titre={nom}
      texte={apercu.data ? t('modele.apercu') : t(`modele.modifier${canal}`)}
      valider={t(apercu.data ? 'commun.enregistrer' : 'modele.voir')}
      enCours={apercu.isPending || enregistrement.isPending}
      erreur={apercu.error ?? enregistrement.error}
      envoyer={envoyer}
      fermer={fermer}
    >
      {apercu.data ? (
        <>
          {apercu.data.html ? (
            // Sans aucun droit : ni script, ni lien, ni formulaire.
            <iframe
              className="apercu-email"
              title={t('modele.EMAIL')}
              sandbox=""
              srcDoc={apercu.data.html}
            />
          ) : (
            <div className="apercu-push">
              <b>{apercu.data.titre}</b>
              <p className="message">{apercu.data.contenu}</p>
            </div>
          )}
          <button type="button" className="lien" onClick={() => apercu.reset()}>
            {t('modele.corriger')}
          </button>
        </>
      ) : (
        <>
          <Champ
            nom="titre"
            libelle={t('modele.titreChamp')}
            erreur={erreurs.titre}
            autoComplete="off"
            maxLength={100}
            value={texte.titre}
            onChange={({ target }) => changer({ titre: target.value })}
          />
          <div className="champ">
            <label htmlFor="contenu">{t('modele.contenuChamp')}</label>
            <textarea
              id="contenu"
              ref={zone}
              rows={canal === 'EMAIL' ? 9 : 5}
              maxLength={LONGUEUR_MODELE[canal]}
              aria-invalid={!!erreurs.contenu}
              aria-describedby={erreurs.contenu ? 'contenu-erreur' : undefined}
              value={texte.contenu}
              onChange={({ target }) => changer({ contenu: target.value })}
            />
            {canal === 'EMAIL' && <p className="discret">{t('modele.aideContenu')}</p>}
            {erreurs.contenu && (
              <p id="contenu-erreur" className="champ-erreur">
                {erreurs.contenu}
              </p>
            )}
          </div>
          <div>
            <p className="discret">{t('modele.variables')}</p>
            <div className="variables">
              {variables.map((variable) => (
                <button
                  key={variable}
                  type="button"
                  className="bouton"
                  onClick={() => ajouter(variable)}
                >{`{${variable}}`}</button>
              ))}
            </div>
          </div>
          {origine && estModifie({ ...modele, ...texte }) && (
            <button type="button" className="lien" onClick={() => changer(origine)}>
              {t('modele.origine')}
            </button>
          )}
        </>
      )}
    </Fenetre>
  );
}
