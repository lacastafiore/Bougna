import { ajouterMinutes } from './temps';

/**
 * Rappel à envoyer avant une échéance, ou null. « avances » donne les minutes
 * avant l'échéance (J-1 et H-2 : [1440, 120]).
 *
 * Seul le palier le plus proche de l'échéance compte : après une panne, un seul
 * message part. Il est inutile s'il a déjà été envoyé, ou si la personne vient
 * d'être prévenue (« connuLe » : réservation confirmée après ce palier).
 */
export function rappelDu(
  {
    echeance,
    dernierRappelLe,
    connuLe,
  }: { echeance: Date; dernierRappelLe: Date | null; connuLe: Date | null },
  avances: readonly number[],
  maintenant: Date,
): Date | null {
  if (maintenant >= echeance) return null;
  const palier = avances
    .map((minutes) => ajouterMinutes(echeance, -minutes))
    .filter((date) => date <= maintenant)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  if (!palier) return null;
  if (dernierRappelLe && dernierRappelLe >= palier) return null;
  if (connuLe && connuLe >= palier) return null;
  return palier;
}
