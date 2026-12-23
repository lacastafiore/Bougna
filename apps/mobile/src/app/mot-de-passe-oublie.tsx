import { schemaDemandeOtp, schemaReinitialisationMotDePasse } from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { useConfig } from '@/api/requetes';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Champ } from '@/composants/Champ';
import { ChampCode } from '@/composants/ChampCode';
import { Ecran } from '@/composants/Ecran';
import { demanderCode, RenvoiCode } from '@/composants/RenvoiCode';
import { Texte } from '@/composants/Texte';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

/** US-GEN-02 : demande du code, puis choix du nouveau mot de passe. */
export default function MotDePasseOublie() {
  const { t } = useTranslation();
  const router = useRouter();
  const [telephone, setTelephone] = useState<string>();
  const formulaire = useFormulaire({ telephone: '', code: '', nouveauMotDePasse: '' });
  const { valeurs, erreurs, changer } = formulaire;
  const canal = useConfig().data?.codesCanal ?? 'EMAIL';

  const demande = useMutation({
    mutationFn: async (corps: { telephone: string }) => {
      await api.appeler('/auth/password/forgot', { methode: 'POST', corps, publique: true });
      return corps.telephone;
    },
    onSuccess: setTelephone,
  });
  const changement = useMutation({
    mutationFn: (corps: object) =>
      api.appeler('/auth/password/reset', { methode: 'POST', corps, publique: true }),
    onSuccess: () => {
      annoncer(t('oubli.change'));
      router.replace('/connexion');
    },
  });

  const demander = () => {
    const corps = formulaire.valider(schemaDemandeOtp);
    if (corps && !demande.isPending) demande.mutate(corps);
  };
  const valider = () => {
    const corps = formulaire.valider(schemaReinitialisationMotDePasse, { ...valeurs, telephone });
    if (corps && !changement.isPending) changement.mutate(corps);
  };
  return (
    <Ecran titre={t('oubli.titre')} retour="/connexion" largeur={420} centre>
      {telephone === undefined ? (
        <>
          <Texte style={{ textAlign: 'center' }}>{t(`oubli.intro.${canal}`)}</Texte>
          <Champ
            libelle={t('inscription.telephone')}
            value={valeurs.telephone}
            onChangeText={(valeur) => changer('telephone', valeur)}
            erreur={erreurs.telephone}
            autoComplete="tel"
            inputMode="tel"
            placeholder="077 12 34 56"
            onSubmitEditing={demander}
          />
          <BandeauErreur erreur={demande.error} />
          <Bouton titre={t('oubli.envoyer')} onPress={demander} enCours={demande.isPending} />
        </>
      ) : (
        <>
          <Texte style={{ textAlign: 'center' }}>{t(`oubli.envoye.${canal}`, { telephone })}</Texte>
          <ChampCode
            valeur={valeurs.code}
            erreur={erreurs.code}
            onChange={(code) => changer('code', code)}
          />
          <Champ
            libelle={t('oubli.nouveau')}
            value={valeurs.nouveauMotDePasse}
            onChangeText={(valeur) => changer('nouveauMotDePasse', valeur)}
            erreur={erreurs.nouveauMotDePasse}
            aide={t('inscription.motDePasseAide')}
            secureTextEntry
            autoComplete="new-password"
            onSubmitEditing={valider}
          />
          <BandeauErreur erreur={changement.error} />
          <Bouton titre={t('oubli.valider')} onPress={valider} enCours={changement.isPending} />
          <RenvoiCode envoyer={() => demanderCode('/auth/password/forgot', telephone)} dejaEnvoye />
        </>
      )}
    </Ecran>
  );
}
