import { type ReponseSession, schemaConnexion } from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { type TextInput, View } from 'react-native';
import { api } from '@/api';
import { ErreurApi } from '@/api/erreurs';
import { ouvrirSession, useSession } from '@/api/session';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Champ } from '@/composants/Champ';
import { Ecran } from '@/composants/Ecran';
import { Logo } from '@/composants/Logo';
import { Texte } from '@/composants/Texte';
import { ApresConnexion } from '@/ecrans/ApresConnexion';
import { useFormulaire } from '@/outils/formulaire';
import { lireInscription, useInscription } from '@/outils/memoire';

/** GEN-02 (US-GEN-02). */
export default function Connexion() {
  const { t } = useTranslation();
  const router = useRouter();
  const motDePasse = useRef<ComponentRef<typeof TextInput>>(null);
  const connecte = useSession((s) => s.statut === 'connecte');
  const formulaire = useFormulaire({ identifiant: '', motDePasse: '' });
  const { valeurs, erreurs, changer } = formulaire;

  const connexion = useMutation({
    mutationFn: async (corps: object) =>
      ouvrirSession(
        await api.appeler<ReponseSession>('/auth/login', {
          methode: 'POST',
          corps,
          publique: true,
        }),
      ),
    onError: (erreur) => {
      // Inscription jamais terminée : un nouveau code permet de la reprendre.
      if (!(erreur instanceof ErreurApi) || erreur.code !== 'TELEPHONE_NON_VERIFIE') return;
      const enCours = lireInscription(erreur.details);
      if (!enCours) return;
      useInscription.setState({ enCours, codeEnvoye: false });
      router.push('/verification');
    },
  });
  if (connecte) return <ApresConnexion />;

  const envoyer = () => {
    const corps = formulaire.valider(schemaConnexion);
    if (corps && !connexion.isPending) connexion.mutate(corps);
  };
  return (
    <Ecran retour="/" largeur={420}>
      <View style={{ alignItems: 'center' }}>
        <Logo />
      </View>
      <Texte variante="titre" style={{ textAlign: 'center' }}>
        {t('connexion.titre')}
      </Texte>
      <Texte style={{ textAlign: 'center' }}>{t('connexion.intro')}</Texte>
      <Champ
        libelle={t('connexion.identifiant')}
        value={valeurs.identifiant}
        onChangeText={(valeur) => changer('identifiant', valeur)}
        erreur={erreurs.identifiant}
        autoComplete="username"
        textContentType="username"
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="email"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => motDePasse.current?.focus()}
      />
      <Champ
        ref={motDePasse}
        libelle={t('connexion.motDePasse')}
        value={valeurs.motDePasse}
        onChangeText={(valeur) => changer('motDePasse', valeur)}
        erreur={erreurs.motDePasse}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={envoyer}
      />
      <BandeauErreur erreur={connexion.error} />
      <Bouton titre={t('connexion.valider')} onPress={envoyer} enCours={connexion.isPending} />
      <Bouton
        genre="lien"
        titre={t('connexion.oublie')}
        onPress={() => router.push('/mot-de-passe-oublie')}
      />
      <Bouton
        genre="secondaire"
        titre={t('connexion.creer')}
        onPress={() => router.push('/inscription')}
      />
    </Ecran>
  );
}
