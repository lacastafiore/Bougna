import { describe, expect, it } from 'vitest';
import { lireAdresseRefusee, signatureValable, signerWebhook } from './webhook-resend';

// Exemple publié dans la documentation de Svix.
const SECRET = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
const CORPS = Buffer.from('{"test": 2432232314}');
const EN_TETES = {
  id: 'msg_p5jXN8AQM9LWM0D4loKWxJek',
  horodatage: '1614265330',
  signature: 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=',
};
const RECU = new Date(1614265330_000);

describe('signature', () => {
  it("accepte l'exemple officiel, même parmi plusieurs signatures", () => {
    expect(signatureValable(SECRET, EN_TETES, CORPS, RECU)).toBe(true);
    const plusieurs = { ...EN_TETES, signature: `v1,AAAA v2,x ${EN_TETES.signature}` };
    expect(signatureValable(SECRET, plusieurs, CORPS, RECU)).toBe(true);
  });

  it('refuse un corps modifié, un message ancien ou des en-têtes absents', () => {
    expect(signatureValable(SECRET, EN_TETES, Buffer.from('{}'), RECU)).toBe(false);
    expect(signatureValable(SECRET, EN_TETES, CORPS, new Date(+RECU + 301_000))).toBe(false);
    expect(signatureValable(SECRET, {}, CORPS, RECU)).toBe(false);
    const illisible = {
      id: 'a',
      horodatage: 'x',
      signature: `v1,${signerWebhook(SECRET, 'a', 'x', CORPS).toString('base64')}`,
    };
    expect(signatureValable(SECRET, illisible, CORPS, RECU)).toBe(false);
  });
});

describe('lireAdresseRefusee', () => {
  const evenement = (type: string, data: object = {}) => ({
    type,
    data: { to: ['A@b.co'], ...data },
  });

  it('retient les refus définitifs, les plaintes et les blocages', () => {
    expect(
      lireAdresseRefusee(evenement('email.bounced', { bounce: { type: 'Permanent' } })),
    ).toMatchObject({ adresses: ['a@b.co'], notificationId: undefined });
    expect(lireAdresseRefusee(evenement('email.complained'))).not.toBeNull();
    expect(lireAdresseRefusee(evenement('email.suppressed'))).not.toBeNull();
  });

  it('ignore le reste, dont une boîte pleine', () => {
    expect(
      lireAdresseRefusee(evenement('email.bounced', { bounce: { type: 'Transient' } })),
    ).toBeNull();
    expect(lireAdresseRefusee(evenement('email.delivered'))).toBeNull();
    expect(lireAdresseRefusee({ type: 'domain.updated', data: {} })).toBeNull();
    expect(lireAdresseRefusee(null)).toBeNull();
  });
});
