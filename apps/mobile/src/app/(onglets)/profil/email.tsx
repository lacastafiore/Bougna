import {
  type ChangementEmail,
  schemaChangementEmail,
  schemaConfirmationEmail,
} from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { demanderEmail, useConfirmerEmail, useMoi } from '@/api/requetes';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Champ } from '@/composants/Champ';
import { ChampCode } from '@/composants/ChampCode';
import { PageProfil } from '@/composants/PageProfil';
import { RenvoiCode } from '@/composants/RenvoiCode';
import { Texte } from '@/composants/Texte';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

/** Mot de passe et nouvelle adresse, puis le code reçu à cette adresse. */
export default function PageEmail() {
  const { t } = useTranslation();
  const actuelle = useMoi().data?.email;
  const [demande, setDemande] = useState<ChangementEmail | null>(null);
  const formulaire = useFormulaire({ email: '', motDePasse: '' });
  const { valeurs, erreurs, changer } = formulaire;
  const envoi = useMutation({
    mutationFn: demanderEmail,
    onSuccess: (_reponse, corps) => setDemande(corps),
    onError: (erreur) => formulaire.recevoir(erreur),
  });
  const envoyer = () => {
    const corps = formulaire.valider(schemaChangementEmail);
    if (corps && !envoi.isPending) envoi.mutate(corps);
  };
  return (
    <PageProfil titre={t('email.titre')}>
      {demande ? (
        <SaisieCode demande={demande} corriger={() => setDemande(null)} />
      ) : (
        <>
          {actuelle !== undefined && <Texte>{t('email.intro', { email: actuelle })}</Texte>}
          <Champ
            libelle={t('email.nouvelle')}
            value={valeurs.email}
            onChangeText={(valeur) => changer('email', valeur)}
            erreur={erreurs.email}
            inputMode="email"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
          />
          <Champ
            libelle={t('email.motDePasse')}
            value={valeurs.motDePasse}
            onChangeText={(valeur) => changer('motDePasse', valeur)}
            erreur={erreurs.motDePasse}
            secureTextEntry
            autoComplete="current-password"
            onSubmitEditing={envoyer}
          />
          <BandeauErreur erreur={envoi.error} />
          <Bouton titre={t('email.envoyer')} onPress={envoyer} enCours={envoi.isPending} />
        </>
      )}
    </PageProfil>
  );
}

function SaisieCode({ demande, corriger }: { demande: ChangementEmail; corriger: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { email } = demande;
  const formulaire = useFormulaire({ code: '' });
  const confirmation = useConfirmerEmail();
  const valider = (code: string) => {
    const corps = formulaire.valider(schemaConfirmationEmail, { email, code });
    if (!corps || confirmation.isPending) return;
    confirmation.mutate(corps, {
      onSuccess: () => {
        annoncer(t('email.change', { email }));
        router.dismissTo('/profil/informations');
      },
    });
  };
  return (
    <>
      <Texte>{t('email.code', { email })}</Texte>
      <ChampCode
        valeur={formulaire.valeurs.code}
        erreur={formulaire.erreurs.code}
        onChange={(code) => {
          formulaire.changer('code', code);
          if (code.length === 6) valider(code);
        }}
        onSubmit={() => valider(formulaire.valeurs.code)}
      />
      <BandeauErreur erreur={confirmation.error} />
      <Bouton
        titre={t('email.valider')}
        onPress={() => valider(formulaire.valeurs.code)}
        enCours={confirmation.isPending}
      />
      <RenvoiCode envoyer={() => demanderEmail(demande)} dejaEnvoye />
      <Bouton genre="lien" titre={t('email.corriger')} onPress={corriger} />
    </>
  );
}
