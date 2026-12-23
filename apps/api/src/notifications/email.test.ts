import { describe, expect, it } from 'vitest';
import { composerEmail } from './email';

const base = { titre: 'Annonce refusée', contenu: 'Bonjour Awa.', contact: 'contact@bougna.test' };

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

  it('place le code juste après la première phrase', () => {
    const { text } = composerEmail({ ...base, contenu: 'Saisissez :\nIl expire.', code: '012345' });
    expect(text).toContain('Saisissez :\n\n012345\n\nIl expire.');
  });

  it('montre le bouton, le code et la réponse seulement quand ils existent', () => {
    const simple = composerEmail({ ...base, contact: '' });
    expect(simple.html).not.toContain('Ouvrir l’application');
    expect(simple.html + simple.text).not.toContain('Écrivez-nous');
    const complet = composerEmail({
      ...base,
      code: '012345',
      url: 'https://bougna.test/a?b=1&c=2',
    });
    expect(complet.html).toContain('>012345</p>');
    expect(complet.html).toContain('href="https://bougna.test/a?b=1&amp;c=2"');
    expect(complet.text).toContain('Ouvrir l’application : https://bougna.test/a?b=1&c=2');
    // Jamais « répondez à cet email » : l'expéditeur affiché n'est pas l'adresse de contact.
    expect(complet.text).toContain('Écrivez-nous à contact@bougna.test.');
    expect(complet.html).toContain('href="mailto:contact@bougna.test"');
  });
});
