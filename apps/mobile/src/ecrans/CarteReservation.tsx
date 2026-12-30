import type { ReponseResumeReservation } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge } from '@/composants/Badge';
import { Moyenne } from '@/composants/Etoiles';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';
import { formaterInstant, formaterPeriode } from '@/outils/dates';
import { formaterMontant } from '@/outils/montants';
import {
  adresseReservation,
  estSansSuite,
  netLoueur,
  tempsRestant,
  TONS_RESERVATION,
} from '@/outils/reservation';

/**
 * CLI-05 et LOU-04 : une réservation de la liste. Impayée, elle ouvre directement le
 * paiement. Le loueur voit le client et son revenu net.
 */
export function CarteReservation({
  reservation: r,
  vertical,
}: {
  reservation: ReponseResumeReservation;
  vertical: boolean;
}) {
  const { t } = useTranslation();
  const aPayer = r.statut === 'EN_ATTENTE_PAIEMENT';
  const duree = r.reponseLoueurAvant && tempsRestant(r.reponseLoueurAvant, new Date());
  const recue = r.vuePar === 'loueur';
  const net = netLoueur(r);
  const libelleNet = estSansSuite(r.statut)
    ? net > 0 && 'recues.partAnnulation'
    : r.statut === 'TERMINEE'
      ? 'recues.revenuNet'
      : 'recues.recevrez';
  return (
    <Link href={adresseReservation(r)} asChild>
      <Pressable
        accessibilityRole="link"
        style={StyleSheet.flatten([styles.carte, !vertical && styles.horizontale])}
      >
        <Photo adresse={r.vehicule.miniature} style={vertical ? styles.photoHaute : styles.photo} />
        <View style={styles.textes}>
          <Badge
            ton={TONS_RESERVATION[r.statut]}
            texte={t(recue ? `recues.statuts.${r.statut}` : `reservations.statuts.${r.statut}`)}
          />
          {r.litigeOuvert && <Badge ton="erreur" texte={t('litige.enCours')} />}
          <Texte variante="fort" numberOfLines={1}>
            {`${r.vehicule.marque} ${r.vehicule.modele} ${r.vehicule.annee}`}
          </Texte>
          <Texte variante="petit">
            {`${formaterPeriode(r.debut, r.fin)} · ${recue ? r.contact.nom : [r.zone, r.ville].filter(Boolean).join(', ')}`}
          </Texte>
          {r.noteClient && <Moyenne {...r.noteClient} />}
          {aPayer && r.expireLe && (
            <Texte variante="petit" couleur="ambre700">
              {t('reservations.payerAvant', { heure: formaterInstant(r.expireLe) })}
            </Texte>
          )}
          {r.remplacerAvant && (
            <Texte variante="petit" couleur="ambre700">
              {t('remplacement.avant', { heure: formaterInstant(r.remplacerAvant) })}
            </Texte>
          )}
          {recue && r.statut === 'EN_ATTENTE_LOUEUR' && r.reponseLoueurAvant && (
            <Texte variante="petit" couleur="ambre700">
              {duree
                ? t('recues.avant', { date: formaterInstant(r.reponseLoueurAvant), duree })
                : t('recues.delaiFini')}
            </Texte>
          )}
          {!recue && r.montantRembourse !== null && r.remboursementPct !== null && (
            <Texte variante="petit">
              {t('reservations.rembourse', {
                montant: formaterMontant(r.montantRembourse),
                pct: r.remboursementPct,
              })}
            </Texte>
          )}
          <View style={styles.bas}>
            <Texte variante="fort" style={{ flexShrink: 1 }}>
              {recue
                ? libelleNet && t(libelleNet, { montant: formaterMontant(net) })
                : formaterMontant(r.montantTotal)}
            </Texte>
            <Texte variante="fort" couleur="bleu600">
              {t(
                aPayer
                  ? 'reservations.payer'
                  : r.remplacerAvant
                    ? 'remplacement.voir'
                    : r.avisPossible
                      ? 'avis.noter'
                      : 'reservations.voir',
              )}
            </Texte>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  carte: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  horizontale: { flexDirection: 'row' },
  photo: { width: 104 },
  photoHaute: { width: '100%', aspectRatio: 16 / 10 },
  textes: { flex: 1, minWidth: 0, gap: espaces.xs, padding: espaces.m },
  bas: { flexDirection: 'row', justifyContent: 'space-between', gap: espaces.s },
});
