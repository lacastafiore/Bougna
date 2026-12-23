/** Mise en page des emails : un seul gabarit, pour les notifications et les codes. */
export interface ContenuEmail {
  titre: string;
  contenu: string;
  code?: string;
  /** Page de l'application à ouvrir. */
  url?: string;
  /** Vrai si les réponses arrivent à Bougna. */
  reponsePossible: boolean;
}

const POURQUOI = 'Vous recevez cet email parce que cette adresse est celle d’un compte Bougna.';
const REPONDRE = 'Une question ? Répondez à cet email.';
const NE_PAS_REPONDRE = 'Cet email est automatique : les réponses ne sont pas lues.';
const BOUTON = 'Ouvrir dans Bougna';

const ENTITES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
/** Motifs et noms sont saisis par les utilisateurs : ils ne doivent jamais devenir du HTML. */
const echapper = (texte: string) => texte.replace(/[&<>"']/g, (c) => ENTITES[c] ?? c);

/** Styles en ligne et tableaux : les messageries ignorent les feuilles de style. */
export function composerEmail({ titre, contenu, code, url, reponsePossible }: ContenuEmail): {
  html: string;
  text: string;
} {
  const pied = reponsePossible ? REPONDRE : NE_PAS_REPONDRE;
  const police = "font-family:Inter,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const paragraphes = contenu
    .split(/\n+/)
    .filter((ligne) => ligne.trim())
    .map((ligne) => `<p style="margin:0 0 16px">${echapper(ligne)}</p>`)
    .join('');
  const blocCode = code
    ? `<p style="margin:8px 0 24px;padding:16px;background:#EEF4FE;border-radius:12px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#241E1C">${echapper(code)}</p>`
    : '';
  const bouton = url
    ? `<p style="margin:8px 0 24px"><a href="${echapper(url)}" style="display:inline-block;padding:14px 24px;background:#1E6FE0;border-radius:12px;color:#FFFFFF;font-weight:700;text-decoration:none">${BOUTON}</a></p>`
    : '';
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${echapper(titre)}</title>
</head>
<body style="margin:0;padding:0;background:#F6F4F1">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F4F1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;${police}font-size:16px;line-height:1.5;color:#241E1C">
<tr><td style="padding:0 8px 16px;font-size:26px;font-weight:800;letter-spacing:-1px"><span style="color:#1E81F8">b</span>ougna</td></tr>
<tr><td style="padding:28px 24px 12px;background:#FFFFFF;border-radius:16px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3">${echapper(titre)}</h1>
${paragraphes}${blocCode}${bouton}
</td></tr>
<tr><td style="padding:16px 8px;font-size:13px;color:#6B625E">${pied}<br>${POURQUOI}</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
  const text = [titre, contenu, url && `${BOUTON} : ${url}`, `${pied}\n${POURQUOI}`]
    .filter(Boolean)
    .join('\n\n');
  return { html, text };
}
