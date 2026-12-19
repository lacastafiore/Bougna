import type { ReponseVersement, StatutVersement } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { useMutation } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { lireReleve, useLoueurAJour, useRevenus, useVersements } from '@/api/loueur';
import { useSession } from '@/api/session';
import { Badge } from '@/composants/Badge';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { EcranListe } from '@/composants/EcranListe';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { Texte } from '@/composants/Texte';
import { MoyensEncaissement } from '@/ecrans/MoyensEncaissement';
import { formaterJour, formaterPeriode } from '@/outils/dates';
import { useFormat } from '@/outils/ecran';
import { formaterMontant } from '@/outils/montants';
import { partagerCsv } from '@/outils/partage';
import { estSansSuite, type TonStatut } from '@/outils/reservation';

const TONS: Record<StatutVersement, TonStatut> = {
  PLANIFIE: 'info',
  BLOQUE: 'erreur',
  EN_COURS: 'attente',
  EFFECTUE: 'succes',
  ECHOUE: 'erreur',
};

/** LOU-05 : revenus nets, versements et moyen d'encaissement. */
export default function PageRevenus() {
  const { t } = useTranslation();
  const { statut, espace } = useSession();
  const actif = statut === 'connecte' && espace === 'loueur';
  useLoueurAJour();
  const revenus = useRevenus(actif);
  const versements = useVersements(actif);
  const export_ = useMutation({
    mutationFn: async () => partagerCsv('versements-bougna.csv', await lireReleve()),
  });
  if (!actif) return <Redirect href="/" />;
  const aucun = versements.data?.pages[0]?.meta.total === 0;
  return (
    <EcranListe
      requete={{
        ...versements,
        refetch: () => Promise.all([versements.refetch(), revenus.refetch()]),
      }}
      rendre={(versement) => <CarteVersement versement={versement} />}
      entete={
        <>
          <Texte variante="titre">{t('revenus.titre')}</Texte>
          {revenus.data ? (
            <Montants {...revenus.data} />
          ) : revenus.error ? (
            <EtatErreur erreur={revenus.error} reessayer={() => void revenus.refetch()} />
          ) : (
            <Squelette hauteurs={[90]} />
          )}
          <MoyensEncaissement />
          <Texte variante="sousTitre">{t('revenus.versements')}</Texte>
          {versements.data && !aucun && (
            <>
              <Bouton
                genre="secondaire"
                icone="telecharger"
                titre={t('revenus.exporter')}
                enCours={export_.isPending}
                onPress={() => export_.mutate()}
              />
              <BandeauErreur erreur={export_.error} />
            </>
          )}
        </>
      }
      vide={<EtatVide icone="revenus" titre={t('revenus.aucun')} texte={t('revenus.aucunTexte')} />}
    />
  );
}

function Montants({
  totalVerse,
  enAttente,
  aVenir,
  tauxCommission,
}: {
  totalVerse: number;
  enAttente: number;
  aVenir: number;
  tauxCommission: number;
}) {
  const { t } = useTranslation();
  const mobile = useFormat() === 'mobile';
  const montants = { totalVerse, enAttente, aVenir };
  return (
    <>
      <View style={[styles.montants, mobile && { flexDirection: 'column' }]}>
        {(['totalVerse', 'enAttente', 'aVenir'] as const).map((nom, i) => (
          <View key={nom} style={[styles.montant, i === 0 && styles.principal]}>
            <Texte variante="petit" couleur={i === 0 ? 'bleu100' : 'encre500'}>
              {t(`revenus.${nom}`)}
            </Texte>
            <Texte
              variante="titre"
              accessibilityRole="none"
              couleur={i === 0 ? 'carte' : 'encre900'}
            >
              {formaterMontant(montants[nom])}
            </Texte>
          </View>
        ))}
      </View>
      <Texte variante="petit">{t('revenus.commission', { taux: tauxCommission })}</Texte>
    </>
  );
}

function CarteVersement({ versement: v }: { versement: ReponseVersement }) {
  const { t } = useTranslation();
  return (
    <Carte>
      <View style={styles.ligne}>
        <Texte variante="sousTitre" accessibilityRole="none">
          {formaterMontant(v.montant)}
        </Texte>
        <Badge ton={TONS[v.statut]} texte={t(`revenus.statuts.${v.statut}`)} />
      </View>
      <Texte variante="petit">
        {[
          v.dateEffective
            ? t('revenus.verseLe', { date: formaterJour(v.dateEffective) })
            : t('revenus.prevuLe', { date: formaterJour(v.datePrevue) }),
          `${t(`revenus.types.${v.moyen.type}`)} ${v.moyen.numeroMasque}`,
        ].join(' · ')}
      </Texte>
      {v.statut === 'ECHOUE' && <Texte couleur="rouge700">{t('revenus.echec')}</Texte>}
      {v.reservations.map((r) => {
        const annulee = estSansSuite(r.statut);
        return (
          <View key={r.id} style={[styles.ligne, styles.detail]}>
            <View style={{ flex: 1, gap: espaces.xs }}>
              <Badge
                ton={annulee ? 'attente' : 'neutre'}
                texte={t(annulee ? 'revenus.annulation' : 'revenus.location')}
              />
              <Texte numberOfLines={1}>{r.vehicule}</Texte>
              <Texte variante="petit">{`${r.reference} · ${formaterPeriode(r.debut, r.fin)}`}</Texte>
              {annulee && (
                <Texte variante="petit">
                  {t('revenus.annulationTexte', {
                    pct: r.remboursementPct ?? 0,
                    montant: formaterMontant(r.montantPrevu),
                  })}
                </Texte>
              )}
            </View>
            <Texte couleur="encre900">{formaterMontant(r.montant)}</Texte>
          </View>
        );
      })}
    </Carte>
  );
}

const styles = StyleSheet.create({
  montants: { flexDirection: 'row', gap: espaces.m },
  montant: {
    flex: 1,
    padding: espaces.l,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  detail: { paddingTop: espaces.m, borderTopWidth: 1, borderTopColor: couleurs.trait },
  principal: { backgroundColor: couleurs.bleu700, borderColor: couleurs.bleu700 },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaces.m,
  },
});
