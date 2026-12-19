import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useReferentiels } from '@/api/location';
import { useAnnonce } from '@/api/loueur';
import { useConfig } from '@/api/requetes';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { FormulaireAnnonce } from '@/ecrans/FormulaireAnnonce';
import { annoncer } from '@/outils/memoire';

/** LOU-02 : une annonce publiée le reste après une modification. */
export default function ModifierAnnonce() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const annonce = useAnnonce(id, true);
  const referentiels = useReferentiels();
  const config = useConfig();
  const erreur = annonce.error ?? referentiels.error ?? config.error;
  const revenir = () => router.dismissTo({ pathname: '/annonces/[id]', params: { id } });
  return (
    <Ecran titre={t('formulaireAnnonce.modifier')} retour={revenir} largeur={640}>
      {annonce.data && referentiels.data && config.data ? (
        <FormulaireAnnonce
          annonce={annonce.data}
          referentiels={referentiels.data}
          regles={config.data}
          onEnregistree={() => {
            annoncer(t('commun.enregistre'));
            revenir();
          }}
        />
      ) : erreur ? (
        <EtatErreur
          erreur={erreur}
          reessayer={() => {
            void annonce.refetch();
            void referentiels.refetch();
            void config.refetch();
          }}
        />
      ) : (
        <Squelette hauteurs={[240, 180, 180]} />
      )}
    </Ecran>
  );
}
