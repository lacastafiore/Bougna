import type { StatutReservation } from '@bougna/shared';
import type { TFunction } from 'i18next';
import { etatCaution } from '@/outils/actions';
import { formaterMontant } from '@/outils/formats';

/** La même ligne dans le dossier de la réservation et dans celui du litige. */
export function ligneCaution(
  t: TFunction,
  { statut, caution }: { statut: StatutReservation; caution: number },
): [string, string] {
  const etat = etatCaution(statut);
  return [
    t(`transaction.cautions.${etat}`),
    etat === 'AUCUNE' ? t('transaction.sansRemise') : formaterMontant(caution),
  ];
}
