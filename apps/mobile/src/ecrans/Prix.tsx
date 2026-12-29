import type { ConditionAnnulation, ReponseDevis, ReponseReservation } from '@bougna/shared';
import { couleurs, espaces } from '@bougna/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Bandeau } from '@/composants/Bandeau';
import { Texte } from '@/composants/Texte';
import { nommerJours } from '@/outils/messages';
import { formaterMontant } from '@/outils/montants';
import { regrouperTarifs } from '@/outils/periode';
import { estSansSuite, lignesPolitique } from '@/outils/reservation';

type Montants = Pick<
  ReponseDevis,
  'nbJours' | 'montantLocation' | 'montantOptions' | 'montantTotal' | 'caution'
> & { detail?: ReponseDevis['detail'] } & Partial<
    Pick<ReponseReservation, 'statut' | 'montantRembourse' | 'remboursementPct'>
  >;

/** Prix calculé par le serveur ; la caution n'y entre pas (10.2). */
export function Prix({
  montants: {
    detail,
    nbJours,
    montantLocation,
    montantOptions,
    montantTotal,
    caution,
    montantRembourse = null,
    remboursementPct = null,
    statut,
  },
}: {
  montants: Montants;
}) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: espaces.s }}>
      {detail ? (
        regrouperTarifs(detail).map(({ prixJour, jours }) => (
          <LignePrix
            key={prixJour}
            libelle={t('prix.ligne', {
              prix: formaterMontant(prixJour),
              jours: nommerJours(jours),
            })}
            montant={prixJour * jours}
          />
        ))
      ) : (
        <LignePrix libelle={nommerJours(nbJours)} montant={montantLocation} />
      )}
      {montantOptions > 0 && <LignePrix libelle={t('prix.options')} montant={montantOptions} />}
      <View style={[styles.ligne, styles.total]}>
        <Texte variante="fort">{t('prix.total')}</Texte>
        <Texte variante="sousTitre" accessibilityRole="none">
          {formaterMontant(montantTotal)}
        </Texte>
      </View>
      {montantRembourse !== null && remboursementPct !== null ? (
        <>
          <LignePrix
            libelle={t('prix.rembourse', { pct: remboursementPct })}
            montant={-montantRembourse}
          />
          <LignePrix libelle={t('prix.retenu')} montant={montantTotal - montantRembourse} />
        </>
      ) : statut && estSansSuite(statut) ? null : caution > 0 ? (
        <Bandeau ton="attention" titre={t('prix.caution', { montant: formaterMontant(caution) })}>
          {t('prix.cautionTexte')}
        </Bandeau>
      ) : (
        <Texte variante="petit">{t('prix.sansCaution')}</Texte>
      )}
    </View>
  );
}

function LignePrix({ libelle, montant }: { libelle: string; montant: number }) {
  return (
    <View style={styles.ligne}>
      <Texte style={{ flexShrink: 1 }}>{libelle}</Texte>
      <Texte couleur="encre900">{formaterMontant(montant)}</Texte>
    </View>
  );
}

/** Conditions d'annulation (10.4), avec les montants calculés par le serveur. */
export function Politique({
  montants: { conditionsAnnulation, montantTotal },
}: {
  montants: { conditionsAnnulation: ConditionAnnulation[]; montantTotal: number };
}) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: espaces.xs }}>
      {lignesPolitique(conditionsAnnulation).map((ligne) => {
        const { cas, heures, retenu } = ligne;
        const jusqua = ligne.cas === 'entre' ? ligne.jusqua : 0;
        const rendu =
          retenu === 0
            ? t('prix.rendu')
            : retenu < montantTotal
              ? t('prix.renduSauf', { montant: formaterMontant(retenu) })
              : t('prix.nonRendu');
        return (
          <Texte key={`${cas}${heures}`}>
            {t(`prix.politique.${cas}`, { heures, jusqua, rendu })}
          </Texte>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: espaces.m,
  },
  total: { paddingTop: espaces.s, borderTopWidth: 1, borderTopColor: couleurs.trait },
});
