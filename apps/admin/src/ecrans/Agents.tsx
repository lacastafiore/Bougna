'use client';

import {
  type ReponseAgent,
  ROLES_AGENT,
  schemaAjoutAgent,
  schemaModificationAgent,
} from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAgents, useEnregistrerAgent, useReinitialiserAgent } from '@/api/administration';
import { useSession } from '@/api/session';
import { annoncer } from '@/composants/Annonces';
import { Champ } from '@/composants/Champ';
import { Badge, Chargement, EtatErreur } from '@/composants/Elements';
import { Fenetre } from '@/composants/Fenetre';
import { formaterInstant } from '@/outils/formats';

type Action = 'modifier' | 'reinitialiser' | 'retirer';
type Choix = 'nouveau' | { agent: ReponseAgent; action: Action };

/** Comptes du back-office. L'administrateur ne peut pas changer ses propres rôles. */
export function Agents() {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useAgents();
  const moi = useSession((etat) => etat.moi)?.id;
  const [choix, setChoix] = useState<Choix | null>(null);
  return (
    <>
      <header className="entete">
        <h1>{t('agent.titre')}</h1>
        <p className="discret">{t('agent.sousTitre')}</p>
      </header>
      <div className="page">
        <div className="page-outils">
          <button type="button" className="bouton principal" onClick={() => setChoix('nouveau')}>
            {t('agent.ajouter')}
          </button>
        </div>
        {isPending ? (
          <Chargement />
        ) : !data ? (
          <EtatErreur erreur={error} reessayer={() => void refetch()} />
        ) : (
          <ul className="carte page-liste agents">
            {data.map((agent) => (
              <li key={agent.id}>
                <span className="ligne-texte">
                  <b>
                    {agent.prenom} {agent.nom}
                    {agent.id === moi && ` (${t('agent.vous')})`}
                  </b>
                  <small>
                    {agent.email} · {agent.telephone}
                  </small>
                  <small>
                    {agent.derniereConnexion
                      ? t('agent.connexion', { date: formaterInstant(agent.derniereConnexion) })
                      : t('agent.jamais')}
                    {' · '}
                    {t(agent.doubleAuthentification ? 'agent.protege' : 'agent.nonProtege')}
                  </small>
                </span>
                {agent.roles.map((role) => (
                  <Badge key={role} ton="bleu">
                    {t(`roles.${role}`)}
                  </Badge>
                ))}
                {agent.id !== moi && (
                  <span className="actions">
                    {(['modifier', 'reinitialiser', 'retirer'] as const).map((action) => {
                      if (action === 'reinitialiser' && !agent.doubleAuthentification) return null;
                      const libelle = t(`agent.${action}`);
                      return (
                        <button
                          key={action}
                          type="button"
                          className="bouton"
                          aria-label={`${libelle} : ${agent.prenom} ${agent.nom}`}
                          onClick={() => setChoix({ agent, action })}
                        >
                          {libelle}
                        </button>
                      );
                    })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {choix === 'nouveau' && <Ajout fermer={() => setChoix(null)} />}
      {choix &&
        choix !== 'nouveau' &&
        (choix.action === 'reinitialiser' ? (
          <Reinitialisation agent={choix.agent} fermer={() => setChoix(null)} />
        ) : (
          <Modification
            agent={choix.agent}
            retirer={choix.action === 'retirer'}
            fermer={() => setChoix(null)}
          />
        ))}
    </>
  );
}

function Roles({ choisis = [], erreur }: { choisis?: readonly string[]; erreur?: string }) {
  const { t } = useTranslation();
  return (
    <fieldset className="cases">
      <legend>{t('agent.roles')}</legend>
      {ROLES_AGENT.map((role) => (
        <label key={role}>
          <input
            type="checkbox"
            name="roles"
            value={role}
            defaultChecked={choisis.includes(role)}
          />
          <span>
            {t(`roles.${role}`)}
            <small>{t(`agent.droits.${role}`)}</small>
          </span>
        </label>
      ))}
      {erreur && (
        <p className="champ-erreur" role="alert">
          {erreur}
        </p>
      )}
    </fieldset>
  );
}

function Ajout({ fermer }: { fermer: () => void }) {
  const { t } = useTranslation();
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const ajout = useEnregistrerAgent();

  function envoyer(champs: FormData) {
    const lu = schemaAjoutAgent.safeParse({
      ...Object.fromEntries(champs),
      roles: champs.getAll('roles'),
    });
    const invalides: Record<string, string> = {};
    for (const { path, message } of lu.error?.issues ?? []) invalides[String(path[0])] ??= message;
    setErreurs(invalides);
    if (!lu.success) return;
    ajout.mutate(
      { saisie: lu.data },
      {
        onSuccess: ({ prenom }) => {
          annoncer(t('agent.ajoute', { prenom }));
          fermer();
        },
      },
    );
  }

  return (
    <Fenetre
      titre={t('agent.ajouter')}
      texte={t('agent.ajouterTexte')}
      valider={t('agent.ajouter')}
      enCours={ajout.isPending}
      erreur={ajout.error}
      envoyer={envoyer}
      fermer={fermer}
    >
      {(['prenom', 'nom', 'email', 'telephone'] as const).map((nom) => (
        <Champ
          key={nom}
          nom={nom}
          libelle={t(`agent.${nom}`)}
          erreur={erreurs[nom]}
          type={nom === 'email' ? 'email' : nom === 'telephone' ? 'tel' : 'text'}
          autoComplete="off"
        />
      ))}
      <Roles erreur={erreurs.roles} />
    </Fenetre>
  );
}

function Reinitialisation({ agent, fermer }: { agent: ReponseAgent; fermer: () => void }) {
  const { t } = useTranslation();
  const { id, prenom, nom } = agent;
  const reinitialisation = useReinitialiserAgent();
  return (
    <Fenetre
      titre={`${t('agent.reinitialiser')} : ${prenom} ${nom}`}
      texte={t('agent.reinitialiserTexte')}
      valider={t('agent.reinitialiserValider')}
      ton="danger"
      enCours={reinitialisation.isPending}
      erreur={reinitialisation.error}
      envoyer={() =>
        reinitialisation.mutate(id, {
          onSuccess: () => {
            annoncer(t('agent.reinitialise', { prenom }));
            fermer();
          },
        })
      }
      fermer={fermer}
    />
  );
}

function Modification({
  agent,
  retirer,
  fermer,
}: {
  agent: ReponseAgent;
  retirer: boolean;
  fermer: () => void;
}) {
  const { t } = useTranslation();
  const [invalide, setInvalide] = useState<string>();
  const modification = useEnregistrerAgent();
  const { id, prenom, nom } = agent;

  function envoyer(champs: FormData) {
    const saisie = schemaModificationAgent.parse({ roles: champs.getAll('roles') });
    // Retirer tout accès se fait par son propre bouton, jamais par oubli.
    const oubli = !retirer && saisie.roles.length === 0;
    setInvalide(oubli ? t('agent.aucunRole') : undefined);
    if (oubli) return;
    modification.mutate(
      { id, saisie },
      {
        onSuccess: () => {
          annoncer(t(retirer ? 'agent.retire' : 'agent.modifie', { prenom }));
          fermer();
        },
      },
    );
  }

  return (
    <Fenetre
      titre={`${t(retirer ? 'agent.retirer' : 'agent.modifier')} : ${prenom} ${nom}`}
      texte={t(retirer ? 'agent.retirerTexte' : 'agent.modifierTexte')}
      valider={t(retirer ? 'agent.retirer' : 'commun.enregistrer')}
      ton={retirer ? 'danger' : 'principal'}
      enCours={modification.isPending}
      erreur={modification.error}
      envoyer={envoyer}
      fermer={fermer}
    >
      {!retirer && <Roles choisis={agent.roles} erreur={invalide} />}
    </Fenetre>
  );
}
