import { schemaConnexion } from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ouvrirSession, useSession } from '@/api/session';
import { messageErreur } from '@/outils/messages';
import { Bandeau } from './Elements';
import { Logo } from './Logo';

type Champ = 'identifiant' | 'motDePasse';

/** Affichée à la place de l'écran demandé : l'adresse, donc le dossier, est gardée. */
export function Connexion() {
  const { t } = useTranslation();
  const motif = useSession((etat) => etat.motif);
  const [erreurs, setErreurs] = useState<Partial<Record<Champ, string>>>({});
  const connexion = useMutation({ mutationFn: ouvrirSession });

  function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const { data, error } = schemaConnexion.safeParse(
      Object.fromEntries(new FormData(evenement.currentTarget)),
    );
    const champs: typeof erreurs = {};
    for (const { path, message } of error?.issues ?? []) champs[path[0] as Champ] ??= message;
    setErreurs(champs);
    if (data && !connexion.isPending) connexion.mutate(data);
  }

  const champ = (nom: Champ, type: string, autoComplete: string) => (
    <div className="champ">
      <label htmlFor={nom}>{t(`connexion.${nom}`)}</label>
      <input
        id={nom}
        name={nom}
        type={type}
        autoComplete={autoComplete}
        aria-invalid={nom in erreurs}
        aria-describedby={erreurs[nom] && `${nom}-erreur`}
      />
      {erreurs[nom] && (
        <p id={`${nom}-erreur`} className="champ-erreur">
          {erreurs[nom]}
        </p>
      )}
    </div>
  );

  return (
    <main className="connexion">
      <form className="carte" onSubmit={envoyer} method="post" noValidate>
        <Logo />
        <div>
          <h1>{t('connexion.titre')}</h1>
          <p className="discret">{t('connexion.intro')}</p>
        </div>
        {connexion.isError ? (
          <Bandeau ton="rouge">{messageErreur(connexion.error)}</Bandeau>
        ) : (
          motif && <Bandeau ton="ambre">{t(`connexion.${motif}`)}</Bandeau>
        )}
        {champ('identifiant', 'text', 'username')}
        {champ('motDePasse', 'password', 'current-password')}
        <button type="submit" className="bouton principal" disabled={connexion.isPending}>
          {t(connexion.isPending ? 'commun.chargement' : 'connexion.valider')}
        </button>
      </form>
    </main>
  );
}
