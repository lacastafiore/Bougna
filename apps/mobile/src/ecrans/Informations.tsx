import { type ReponseMoi, schemaModificationProfil } from '@bougna/shared';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useModifierProfil, useMoi } from '@/api/requetes';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Champ } from '@/composants/Champ';
import { Texte } from '@/composants/Texte';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

export function Informations() {
  const { data, error, refetch } = useMoi();
  if (data) return <Formulaire moi={data} />;
  if (error) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return <Squelette hauteurs={[70, 70, 70, 70]} />;
}

function Formulaire({ moi }: { moi: ReponseMoi }) {
  const { t } = useTranslation();
  const router = useRouter();
  const modification = useModifierProfil();
  const formulaire = useFormulaire({ prenom: moi.prenom, nom: moi.nom });
  const { valeurs, erreurs, changer } = formulaire;
  // Même règle que l'API : l'identité vérifiée doit rester celle du compte.
  const fige = moi.statutKyc !== 'NON_SOUMIS' && moi.statutKyc !== 'REJETE';

  const envoyer = () => {
    const corps = formulaire.valider(schemaModificationProfil);
    if (!corps) return;
    modification.mutate(corps, {
      onSuccess: () => annoncer(t('commun.enregistre')),
      onError: (erreur) => formulaire.recevoir(erreur),
    });
  };
  return (
    <>
      {(['prenom', 'nom'] as const).map((champ) => (
        <Champ
          key={champ}
          libelle={t(`inscription.${champ}`)}
          value={valeurs[champ]}
          onChangeText={(valeur) => changer(champ, valeur)}
          erreur={erreurs[champ]}
          editable={!fige}
        />
      ))}
      {fige && <Texte variante="petit">{t('informations.nomFige')}</Texte>}
      <BandeauErreur erreur={modification.error} />
      {!fige && (
        <Bouton
          titre={t('commun.enregistrer')}
          onPress={envoyer}
          enCours={modification.isPending}
        />
      )}
      <Champ
        libelle={t('inscription.telephone')}
        value={moi.telephone}
        editable={false}
        aide={t('informations.telephoneFige')}
      />
      <Champ libelle={t('inscription.email')} value={moi.email} editable={false} />
      <Bouton
        genre="secondaire"
        titre={t('email.modifier')}
        onPress={() => router.navigate('/profil/email')}
      />
    </>
  );
}
