import { LOGO_EMAIL } from './logo-email';

/** Identifiant de l'image jointe à chaque email, citée par la page. */
export const ID_LOGO = 'logo-bougna';

/** Mise en page des emails : un seul gabarit, pour les notifications et les codes. */
export interface ContenuEmail {
  titre: string;
  contenu: string;
  code?: string;
  /** Page de l'application à ouvrir. */
  url?: string;
  /** Adresse où écrire à Bougna : l'expéditeur, lui, ne reçoit rien. */
  contact?: string;
}

const AUTOMATIQUE = 'Message envoyé automatiquement.';
const QUESTION = 'Une question ? Écrivez-nous à';
const BOUTON = 'Ouvrir l’application';

const ENTITES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
/** Motifs et noms sont saisis par les utilisateurs : ils ne doivent jamais devenir du HTML. */
const echapper = (texte: string) => texte.replace(/[&<>"']/g, (c) => ENTITES[c] ?? c);

/**
 * Le code vient après le premier paragraphe. Styles en ligne et tableaux : les
 * messageries ignorent les feuilles de style.
 */
export function composerEmail({ titre, contenu, code, url, contact }: ContenuEmail): {
  html: string;
  text: string;
} {
  const police = "font-family:Inter,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const [debut = '', ...suite] = contenu.split(/\n+/).filter((ligne) => ligne.trim());
  const paragraphe = (ligne: string) => `<p style="margin:0 0 16px">${echapper(ligne)}</p>`;
  const blocCode = code
    ? `<p style="margin:8px 0 24px;padding:16px;background:#EEF4FE;border-radius:12px;font-size:32px;font-weight:700;letter-spacing:8px;text-indent:8px;color:#241E1C">${echapper(code)}</p>`
    : '';
  const bouton = url
    ? `<p style="margin:8px 0 24px"><a href="${echapper(url)}" style="display:inline-block;padding:14px 24px;background:#1E6FE0;border-radius:12px;color:#FFFFFF;font-weight:700;text-decoration:none">${BOUTON}</a></p>`
    : '';
  const pied = contact
    ? `${QUESTION} <a href="mailto:${echapper(contact)}" style="color:#1E6FE0">${echapper(contact)}</a>.<br>`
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
<tr><td align="center" style="padding:28px 24px 12px;text-align:center;background:#FFFFFF;border-radius:16px">
<img src="cid:${ID_LOGO}" alt="Bougna" width="${LOGO_EMAIL.largeur}" height="${LOGO_EMAIL.hauteur}" style="display:block;margin:0 auto 24px;border:0">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3">${echapper(titre)}</h1>
${paragraphe(debut)}${blocCode}${suite.map(paragraphe).join('')}${bouton}
</td></tr>
<tr><td align="center" style="padding:16px 8px;text-align:center;font-size:13px;color:#6B625E">${pied}${AUTOMATIQUE}</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
  const text = [
    titre,
    debut,
    code,
    ...suite,
    url && `${BOUTON} : ${url}`,
    contact && `${QUESTION} ${contact}.`,
    AUTOMATIQUE,
  ]
    .filter(Boolean)
    .join('\n\n');
  return { html, text };
}
