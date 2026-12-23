import {
  type ReponseConfig,
  schemaDemandeOtp,
  schemaReinitialisationMotDePasse,
} from '@bougna/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { messageErreur } from '@/outils/messages';
import { annoncer } from './Annonces';
import { Champ } from './Champ';
import { Bandeau } from './Elements';

const envoyer = (chemin: string) => (corps: object) =>
  api.appeler<null>(chemin, { methode: 'POST', corps, publique: true });

/** Premier mot de passe d'un agent, ou mot de passe oublié : un code arrive par email ou SMS. */
export function MotDePasse({ revenir }: { revenir: () => void }) {
  const { t } = useTranslation();
  const [telephone, setTelephone] = useState<string>();
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const config = useQuery({
    queryKey: ['config'],
    queryFn: () => api.appeler<ReponseConfig>('/config', { publique: true }),
  });
  const canal = config.data?.codesCanal ?? 'EMAIL';
  const demande = useMutation({ mutationFn: envoyer('/auth/password/forgot') });
  const changement = useMutation({ mutationFn: envoyer('/auth/password/reset') });
  const { isPending, error } = telephone ? changement : demande;

  function valider(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (isPending) return;
    const saisie = Object.fromEntries(new FormData(evenement.currentTarget));
    const lu = telephone
      ? schemaReinitialisationMotDePasse.safeParse({ ...saisie, telephone })
      : schemaDemandeOtp.safeParse(saisie);
    const champs: Record<string, string> = {};
    for (const { path, message } of lu.error?.issues ?? []) champs[String(path[0])] ??= message;
    setErreurs(champs);
    if (!lu.success) return;
    if (telephone) {
      changement.mutate(lu.data, {
        onSuccess: () => {
          annoncer(t('motDePasse.change'));
          revenir();
        },
      });
    } else {
      demande.mutate(lu.data, { onSuccess: () => setTelephone(lu.data.telephone) });
    }
  }

  return (
    <form onSubmit={valider} method="post" noValidate>
      <p>
        {telephone
          ? t(`motDePasse.envoye.${canal}`, { telephone })
          : t(`motDePasse.intro.${canal}`)}
      </p>
      {error && <Bandeau ton="rouge">{messageErreur(error)}</Bandeau>}
      {telephone ? (
        <>
          <Champ
            key="code"
            nom="code"
            libelle={t('motDePasse.code')}
            erreur={erreurs.code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
          />
          <Champ
            nom="nouveauMotDePasse"
            libelle={t('motDePasse.nouveau')}
            aide={t('motDePasse.nouveauAide')}
            erreur={erreurs.nouveauMotDePasse}
            type="password"
            autoComplete="new-password"
          />
        </>
      ) : (
        <Champ
          key="telephone"
          nom="telephone"
          libelle={t('motDePasse.telephone')}
          erreur={erreurs.telephone}
          type="tel"
          autoComplete="tel"
        />
      )}
      <button type="submit" className="bouton principal" disabled={isPending}>
        {isPending
          ? t('commun.chargement')
          : t(telephone ? 'motDePasse.enregistrer' : 'motDePasse.recevoir')}
      </button>
      <button type="button" className="lien" onClick={revenir} disabled={isPending}>
        {t('motDePasse.revenir')}
      </button>
    </form>
  );
}
