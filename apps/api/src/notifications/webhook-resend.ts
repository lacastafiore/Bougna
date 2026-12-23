import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const TOLERANCE_SECONDES = 5 * 60;

export interface EnTetesWebhook {
  id?: string;
  horodatage?: string;
  signature?: string;
}

/** Signature Svix utilisée par Resend : HMAC-SHA256 de « id.horodatage.corps ». */
export function signerWebhook(secret: string, id: string, horodatage: string, corps: Buffer) {
  return createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64'))
    .update(`${id}.${horodatage}.`)
    .update(corps)
    .digest();
}

/** L'en-tête porte une ou plusieurs signatures « v1,base64 », séparées par des espaces. */
export function signatureValable(
  secret: string,
  { id, horodatage, signature }: EnTetesWebhook,
  corps: Buffer,
  maintenant: Date,
): boolean {
  if (!id || !horodatage || !signature) return false;
  const ecart = Math.abs(maintenant.getTime() / 1000 - Number(horodatage));
  // Un horodatage illisible donne NaN, refusé lui aussi.
  if (!(ecart <= TOLERANCE_SECONDES)) return false;
  const attendue = signerWebhook(secret, id, horodatage, corps);
  return signature.split(' ').some((partie) => {
    const [version, valeur] = partie.split(',');
    const recue = Buffer.from(valeur ?? '', 'base64');
    return version === 'v1' && recue.length === attendue.length && timingSafeEqual(recue, attendue);
  });
}

const schemaEvenement = z.object({
  type: z.string(),
  data: z.object({
    to: z.array(z.string()).default([]),
    tags: z.record(z.string(), z.string()).nullish().catch(null),
    bounce: z.object({ type: z.string(), message: z.string().optional() }).nullish(),
  }),
});

export interface AdresseRefusee {
  adresses: string[];
  notificationId?: string;
  raison: string;
}

/**
 * Adresse à laquelle il ne faut plus écrire : elle n'existe pas, ou la personne a
 * signalé un message comme indésirable. Null pour tout autre événement, dont une
 * boîte pleine, qui peut se vider.
 */
export function lireAdresseRefusee(corps: unknown): AdresseRefusee | null {
  const lu = schemaEvenement.safeParse(corps);
  if (!lu.success) return null;
  const { type, data } = lu.data;
  const raison =
    type === 'email.bounced' && data.bounce?.type === 'Permanent'
      ? 'Adresse refusée par la messagerie'
      : type === 'email.complained'
        ? 'Message signalé comme indésirable'
        : type === 'email.suppressed'
          ? 'Adresse bloquée par Resend'
          : null;
  if (!raison) return null;
  const notificationId = z.uuid().safeParse(data.tags?.notification_id).data;
  return { adresses: data.to.map((adresse) => adresse.toLowerCase()), notificationId, raison };
}
