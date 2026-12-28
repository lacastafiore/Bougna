import type { ReponseTableauDeBord } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { lireReleveMensuel, useLoueurAJour, useTableauDeBord } from '@/api/loueur';
import { useSession } from '@/api/session';
import { BandeauErreur } from '@/composants/Bandeau';
import { Carte, DeuxColonnes } from '@/composants/Carte';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { EnTeteMois } from '@/composants/Mois';
import { Texte } from '@/composants/Texte';
import { ExportFichier } from '@/ecrans/ExportFichier';
import { AFaire, GraphiqueRevenus, VehiculesRentables } from '@/ecrans/Statistiques';
import { formaterMois, jourLocal } from '@/outils/dates';
import { useFormat } from '@/outils/ecran';
import { formaterMontant } from '@/outils/montants';
import { formaterNote } from '@/outils/note';
import { formaterEvolution, moisDemande } from '@/outils/statistiques';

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
          <AFaire {...data.aFaire} />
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

function Chiffres({ tableau }: { tableau: ReponseTableauDeBord }) {
  const { t } = useTranslation();
  const mobile = useFormat() === 'mobile';
  const { revenus, occupation, actuel } = tableau;
  const vide = t('statistiques.aucuneValeur');
  const chiffres = [
    {
      titre: t('statistiques.revenus'),
      valeur: formaterMontant(revenus.montant),
      aide:
        revenus.evolution === null
          ? t('statistiques.moisPrecedent', { montant: formaterMontant(revenus.moisPrecedent) })
          : t('statistiques.evolution', { pct: formaterEvolution(revenus.evolution) }),
    },
    {
      titre: t('statistiques.occupation'),
      valeur: occupation.taux === null ? vide : `${occupation.taux}\u00a0%`,
      aide:
        occupation.taux === null
          ? t('statistiques.rienALouer')
          : t('statistiques.joursLoues', {
              count: occupation.joursLoues,
              total: occupation.joursLouables,
            }),
    },
    {
      titre: t('statistiques.vehiculesPublies'),
      valeur: String(actuel.vehiculesPublies),
      aide: t('statistiques.enLocation', { nombre: actuel.vehiculesEnLocation }),
    },
    {
      titre: t('statistiques.note'),
      valeur: actuel.note === null ? vide : formaterNote(actuel.note),
      aide:
        actuel.nbAvis === 0
          ? t('statistiques.aucunAvis')
          : t('statistiques.nbAvis', { count: actuel.nbAvis }),
    },
  ];
  return (
    <View style={styles.chiffres}>
      {chiffres.map(({ titre, valeur, aide }, i) => {
        const principal = i === 0;
        return (
          <View
            key={titre}
            accessible
            style={[
              styles.chiffre,
              { flexBasis: mobile ? (principal ? '100%' : '40%') : '20%' },
              principal && styles.principal,
            ]}
          >
            <Texte variante="petit" couleur={principal ? 'bleu100' : 'encre500'}>
              {titre}
            </Texte>
            <Texte
              variante="titre"
              accessibilityRole="none"
              couleur={principal ? 'carte' : 'encre900'}
            >
              {valeur}
            </Texte>
            <Texte variante="petit" couleur={principal ? 'bleu100' : 'encre500'}>
              {aide}
            </Texte>
          </View>
        );
      })}
    </View>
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

const styles = StyleSheet.create({
  chiffres: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.m },
  chiffre: {
    flexGrow: 1,
    gap: espaces.xs,
    padding: espaces.l,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  principal: { backgroundColor: couleurs.bleu700, borderColor: couleurs.bleu700 },
});
