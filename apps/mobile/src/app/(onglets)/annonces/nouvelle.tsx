import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useReferentiels } from '@/api/location';
import { useConfig } from '@/api/requetes';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { FormulaireAnnonce } from '@/ecrans/FormulaireAnnonce';
import { annoncer } from '@/outils/memoire';

/** LOU-02 : création d'un brouillon. Photos et documents viennent à la page suivante. */
export default function NouvelleAnnonce() {
  const { t } = useTranslation();
  const router = useRouter();
  const referentiels = useReferentiels();
  const config = useConfig();
  const erreur = referentiels.error ?? config.error;
  return (
    <Ecran titre={t('formulaireAnnonce.nouvelle')} retour="/annonces" largeur={640}>
      {referentiels.data && config.data ? (
        <FormulaireAnnonce
          referentiels={referentiels.data}
          regles={config.data}
          onEnregistree={({ id }) => {
            annoncer(t('formulaireAnnonce.creee'));
            router.replace({ pathname: '/annonces/[id]', params: { id } });
          }}
        />
      ) : erreur ? (
        <EtatErreur
          erreur={erreur}
          reessayer={() => {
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
