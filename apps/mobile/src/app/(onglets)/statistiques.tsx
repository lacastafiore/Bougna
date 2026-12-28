import type { ReponseTableauDeBord } from '@bougna/shared';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { lireReleveMensuel, useLoueurAJour, useTableauDeBord } from '@/api/loueur';
import { useSession } from '@/api/session';
import { BandeauErreur } from '@/composants/Bandeau';
import { Carte, DeuxColonnes } from '@/composants/Carte';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { EnTeteMois } from '@/composants/Mois';
import { Texte } from '@/composants/Texte';
import { ExportFichier } from '@/ecrans/ExportFichier';
import { Chiffres, GraphiqueRevenus, VehiculesRentables } from '@/ecrans/Statistiques';
import { formaterMois, jourLocal } from '@/outils/dates';
import { useFormat } from '@/outils/ecran';
import { moisDemande } from '@/outils/statistiques';

/** LOU-01 : activité du loueur, mois par mois. Le mois est dans l'adresse de la page. */
export default function PageStatistiques() {
  const { t } = useTranslation();
  const router = useRouter();
  const { statut, espace } = useSession();
  const actif = statut === 'connecte' && espace === 'loueur';
  const actuel = jourLocal(new Date()).slice(0, 7);
  const mois = moisDemande(useLocalSearchParams<{ mois?: string }>().mois, actuel);
  const mobile = useFormat() === 'mobile';
  useLoueurAJour();
  const { data, error, refetch } = useTableauDeBord(actif, mois);
  if (!actif) return <Redirect href="/" />;
  const changerMois = (nouveau: string) => router.setParams({ mois: nouveau });
  return (
    <Ecran titre={t('statistiques.titre')} retour={() => router.navigate('/profil')} largeur={1040}>
      <EnTeteMois
        mois={mois}
        premier={data?.premierMois}
        dernier={actuel}
        onChanger={changerMois}
      />
      {data ? (
        <>
          <BandeauErreur erreur={error} />
          <Chiffres tableau={data} />
          <DeuxColonnes
            principale={
              <>
                <GraphiqueRevenus tableau={data} onChoisir={changerMois} />
                {/* Sur téléphone, avant la liste des véhicules, qui peut être longue. */}
                {mobile && <Releve tableau={data} />}
                <VehiculesRentables vehicules={data.vehicules} />
              </>
            }
            laterale={
              <>
                {!mobile && <Releve tableau={data} />}
                <Carte titre={t('statistiques.commentTitre')}>
                  <Texte>{t('statistiques.comment')}</Texte>
                </Carte>
              </>
            }
          />
        </>
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[180, 220, 160]} />
      )}
    </Ecran>
  );
}

function Releve({ tableau: { mois, termine, releve } }: { tableau: ReponseTableauDeBord }) {
  const { t } = useTranslation();
  return (
    <Carte titre={t('statistiques.releve')}>
      <Texte>
        {releve
          ? t('statistiques.releveTexte', { mois: formaterMois(mois) })
          : t(termine ? 'statistiques.releveAucun' : 'statistiques.relevePlusTard')}
      </Texte>
      {/* Un autre mois est un autre fichier : l'erreur ou l'attente du précédent disparaît. */}
      {releve && <ExportFichier key={mois} genre="pdf" lire={() => lireReleveMensuel(mois)} />}
    </Carte>
  );
}
