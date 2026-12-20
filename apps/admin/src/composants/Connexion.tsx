import { schemaConnexion } from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ouvrirSession, useSession } from '@/api/session';
import { messageErreur } from '@/outils/messages';
import { Champ } from './Champ';
import { EtapeDoubleAuthentification } from './DoubleAuthentification';
import { Bandeau } from './Elements';
import { Logo } from './Logo';
import { MotDePasse } from './MotDePasse';

/** Affichée à la place de l'écran demandé : l'adresse, donc le dossier, est gardée. */
export function Connexion() {
  const { t } = useTranslation();
  const [oubli, setOubli] = useState(false);
  const { statut, activer } = useSession();
  const aVerifier = statut === 'aVerifier';
  return (
    <main className="connexion">
      <div className="carte">
        <Logo />
        <div>
          <h1>
            {t(
              aVerifier
                ? 'doubleAuthentification.titre'
                : oubli
                  ? 'motDePasse.titre'
                  : 'connexion.titre',
            )}
          </h1>
          <p className="discret">{t('connexion.intro')}</p>
        </div>
        {aVerifier ? (
          <EtapeDoubleAuthentification activer={activer} />
        ) : oubli ? (
          <MotDePasse revenir={() => setOubli(false)} />
        ) : (
          <Identification oublier={() => setOubli(true)} />
        )}
      </div>
    </main>
  );
}

function Identification({ oublier }: { oublier: () => void }) {
  const { t } = useTranslation();
  const motif = useSession((etat) => etat.motif);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const connexion = useMutation({ mutationFn: ouvrirSession });

  function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const { data, error } = schemaConnexion.safeParse(
      Object.fromEntries(new FormData(evenement.currentTarget)),
    );
    const champs: typeof erreurs = {};
    for (const { path, message } of error?.issues ?? []) champs[String(path[0])] ??= message;
    setErreurs(champs);
    if (data && !connexion.isPending) connexion.mutate(data);
  }

  return (
    <form onSubmit={envoyer} method="post" noValidate>
      {connexion.isError ? (
        <Bandeau ton="rouge">{messageErreur(connexion.error)}</Bandeau>
      ) : (
        motif && <Bandeau ton="ambre">{t(`connexion.${motif}`)}</Bandeau>
      )}
      <Champ
        nom="identifiant"
        libelle={t('connexion.identifiant')}
        erreur={erreurs.identifiant}
        type="text"
        autoComplete="username"
      />
      <Champ
        nom="motDePasse"
        libelle={t('connexion.motDePasse')}
        erreur={erreurs.motDePasse}
        type="password"
        autoComplete="current-password"
      />
      <button type="submit" className="bouton principal" disabled={connexion.isPending}>
        {t(connexion.isPending ? 'commun.chargement' : 'connexion.valider')}
      </button>
      <button type="button" className="lien" onClick={oublier}>
        {t('connexion.oubli')}
      </button>
    </form>
  );
}
