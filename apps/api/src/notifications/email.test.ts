import { describe, expect, it } from 'vitest';
import { composerEmail } from './email';

const base = { titre: 'Annonce refusée', contenu: 'Bonjour Awa.', reponsePossible: true };

describe('composerEmail', () => {
  it('neutralise le HTML saisi par un utilisateur', () => {
    const { html, text } = composerEmail({
      ...base,
      contenu: 'Motif : <a href="https://pirate.test">cliquez</a> & "vite"',
    });
    expect(html).not.toContain('<a href="https://pirate.test"');
    expect(html).toContain('&lt;a href=&quot;https://pirate.test&quot;&gt;cliquez&lt;/a&gt; &amp;');
    expect(text).toContain('<a href="https://pirate.test">');
  });

  it('montre le bouton, le code et la réponse seulement quand ils existent', () => {
    const simple = composerEmail({ ...base, reponsePossible: false });
    expect(simple.html).not.toContain('Ouvrir dans Bougna');
    expect(simple.text).toContain('les réponses ne sont pas lues');
    const complet = composerEmail({
      ...base,
      code: '012345',
      url: 'https://bougna.test/a?b=1&c=2',
    });
    expect(complet.html).toContain('>012345</p>');
    expect(complet.html).toContain('href="https://bougna.test/a?b=1&amp;c=2"');
    expect(complet.text).toContain('Ouvrir dans Bougna : https://bougna.test/a?b=1&c=2');
    expect(complet.text).toContain('Répondez à cet email');
  });
});
