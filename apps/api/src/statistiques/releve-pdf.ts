import { readFileSync } from 'node:fs';
import { couleurs, logo } from '@bougna/ui';
import PDFDocument from 'pdfkit';
import { formaterDate, formaterMois, formaterMontant, formaterNombre } from '../commun/format';
import { type Releve, totaux } from './releve';

const MARGE = 40;
const BAS = 60;
const RETRAIT = 6;

/** Les polices de l'application, lues une seule fois. */
let polices: Record<'texte' | 'gras' | 'titre', Buffer> | undefined;
const lirePolices = () =>
  (polices ??= {
    texte: readFileSync(
      require.resolve('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    ),
    gras: readFileSync(
      require.resolve('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
    ),
    titre: readFileSync(
      require.resolve('@expo-google-fonts/manrope/800ExtraBold/Manrope_800ExtraBold.ttf'),
    ),
  });

interface Colonne {
  titre: string;
  largeur: number;
  droite?: true;
}

/** Une cellule : un texte, ou un texte et une précision en petit dessous. */
type Cellule = string | [texte: string, precision: string];

/** Relevé mensuel en PDF, au format A4. */
export async function dessinerReleve(releve: Releve): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGE, left: MARGE, right: MARGE, bottom: BAS },
    bufferPages: true,
    lang: 'fr-FR',
    info: { Title: `Relevé Bougna, ${formaterMois(releve.mois)}`, Author: 'Bougna' },
  });
  const morceaux: Buffer[] = [];
  const fini = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (morceau: Buffer) => morceaux.push(morceau));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
    doc.on('error', reject);
  });
  for (const [nom, police] of Object.entries(lirePolices())) doc.registerFont(nom, police);

  enTete(doc, releve);
  resume(doc, releve);
  locations(doc, releve);
  versements(doc, releve);
  piedsDePage(doc, releve);
  doc.end();
  return fini;
}

type Doc = PDFKit.PDFDocument;
const largeurUtile = (doc: Doc) => doc.page.width - 2 * MARGE;

function enTete(doc: Doc, { mois, loueur, etabliLe }: Releve): void {
  const [x = 0, y = 0] = logo.cadre.split(' ').map(Number);
  doc.save();
  doc.translate(MARGE, MARGE).scale(0.066).translate(-x, -y);
  doc.path(logo.symbole).fill(logo.bleu, 'evenodd');
  doc.path(logo.lettres).fill(logo.encre, 'evenodd');
  doc.restore();

  doc
    .font('texte')
    .fontSize(9)
    .fillColor(couleurs.encre500)
    .text(`Établi le ${formaterDate(etabliLe)}`, MARGE, MARGE + 14, { align: 'right' });
  doc
    .font('titre')
    .fontSize(20)
    .fillColor(couleurs.encre900)
    .text(`Relevé mensuel : ${formaterMois(mois)}`, MARGE, MARGE + 62);
  doc.font('gras').fontSize(11).text(loueur, { paragraphGap: 2 });
  doc
    .font('texte')
    .fontSize(9)
    .fillColor(couleurs.encre500)
    .text("Ce document n'est pas une facture.");
  doc.moveDown(1.5);
}

function resume(doc: Doc, releve: Releve): void {
  const { montant, commission, net, verse } = totaux(releve);
  const cases: [string, number][] = [
    ['Payé par les clients', montant],
    ['Commission Bougna', commission],
    ['Vos revenus nets', net],
    ['Versé dans le mois', verse],
  ];
  const ecart = 8;
  const largeur = (largeurUtile(doc) - ecart * (cases.length - 1)) / cases.length;
  const y = doc.y;
  cases.forEach(([titre, valeur], i) => {
    const x = MARGE + i * (largeur + ecart);
    const principal = i === 2;
    doc.roundedRect(x, y, largeur, 48, 6).fill(principal ? couleurs.bleu700 : couleurs.bleu50);
    doc
      .font('texte')
      .fontSize(8)
      .fillColor(principal ? couleurs.bleu100 : couleurs.encre500)
      .text(titre, x + 8, y + 9, { width: largeur - 16 });
    doc
      .font('gras')
      .fontSize(12)
      .fillColor(principal ? couleurs.carte : couleurs.encre900)
      .text(formaterMontant(valeur), x + 8, y + 24, { width: largeur - 16 });
  });
  doc.y = y + 48 + 22;
}

function locations(doc: Doc, releve: Releve): void {
  const { montant, commission, net } = totaux(releve);
  tableau(doc, {
    titre: 'Locations parties dans le mois (en FCFA)',
    vide: 'Aucune location ce mois-ci.',
    colonnes: [
      { titre: 'Réservation', largeur: 0.2 },
      { titre: 'Véhicule', largeur: 0.22 },
      { titre: 'Dates', largeur: 0.13 },
      { titre: 'Payé', largeur: 0.15, droite: true },
      { titre: 'Commission', largeur: 0.15, droite: true },
      { titre: 'Net', largeur: 0.15, droite: true },
    ],
    lignes: releve.locations.map((l) => [
      l.annulation ? [l.reference, l.annulation] : l.reference,
      l.vehicule,
      [formaterDate(l.debut), `au ${formaterDate(l.fin)}`],
      formaterNombre(l.montant),
      formaterNombre(l.commission),
      formaterNombre(l.net),
    ]),
    total: [
      'Total',
      '',
      '',
      formaterNombre(montant),
      formaterNombre(commission),
      formaterNombre(net),
    ],
  });
  if (releve.locations.some((l) => l.annulation)) {
    note(doc, 'Annulation : seule la part gardée après le remboursement du client est comptée.');
  }
}

function versements(doc: Doc, releve: Releve): void {
  tableau(doc, {
    titre: 'Versements reçus dans le mois (en FCFA)',
    vide: 'Aucun versement ce mois-ci.',
    colonnes: [
      { titre: 'Date', largeur: 0.14 },
      { titre: 'Compte', largeur: 0.31 },
      { titre: 'Réservations', largeur: 0.37 },
      { titre: 'Montant', largeur: 0.18, droite: true },
    ],
    lignes: releve.versements.map((v) => [
      formaterDate(v.date),
      v.moyen,
      v.references.join(', '),
      formaterNombre(v.montant),
    ]),
    total: ['Total', '', '', formaterNombre(totaux(releve).verse)],
  });
  if (releve.versements.length > 0) {
    note(doc, "Un versement peut concerner une location d'un autre mois.");
  }
}

function note(doc: Doc, texte: string): void {
  doc
    .font('texte')
    .fontSize(8)
    .fillColor(couleurs.encre500)
    .text(texte, MARGE, doc.y - 12);
  doc.y += 18;
}

function tableau(
  doc: Doc,
  {
    titre,
    vide,
    colonnes,
    lignes,
    total,
  }: {
    titre: string;
    vide: string;
    colonnes: readonly Colonne[];
    lignes: readonly (readonly Cellule[])[];
    total: readonly string[];
  },
): void {
  const utile = largeurUtile(doc);
  const fin = () => doc.page.height - BAS;

  const mesurer = (cellules: readonly Cellule[], police: string) =>
    Math.max(
      ...cellules.map((cellule, i) => {
        const width = (colonnes[i]?.largeur ?? 0) * utile - 2 * RETRAIT;
        const [texte, precision] = typeof cellule === 'string' ? [cellule] : cellule;
        const hauteur = doc.font(police).fontSize(9).heightOfString(texte, { width });
        if (!precision) return hauteur;
        return hauteur + doc.font('texte').fontSize(8).heightOfString(precision, { width });
      }),
    ) +
    2 * RETRAIT;

  const ligne = (cellules: readonly Cellule[], police: string, fond?: string) => {
    const hauteur = mesurer(cellules, police);
    const y = doc.y;
    if (fond) doc.rect(MARGE, y, utile, hauteur).fill(fond);
    let x = MARGE;
    cellules.forEach((cellule, i) => {
      const { largeur = 0, droite } = colonnes[i] ?? {};
      const [texte, precision] = typeof cellule === 'string' ? [cellule] : cellule;
      const options = {
        width: largeur * utile - 2 * RETRAIT,
        align: droite ? ('right' as const) : ('left' as const),
      };
      doc
        .font(police)
        .fontSize(9)
        .fillColor(couleurs.encre900)
        .text(texte, x + RETRAIT, y + RETRAIT, options);
      if (precision) {
        doc.font('texte').fontSize(8).fillColor(couleurs.encre500).text(precision, options);
      }
      x += largeur * utile;
    });
    doc.y = y + hauteur;
    doc
      .moveTo(MARGE, doc.y)
      .lineTo(MARGE + utile, doc.y)
      .lineWidth(0.5)
      .stroke(couleurs.trait);
  };
  const titres = () =>
    ligne(
      colonnes.map((c) => c.titre),
      'gras',
      couleurs.bleu50,
    );

  // Le titre reste avec la première ligne.
  if (doc.y + 90 > fin()) doc.addPage();
  doc
    .font('titre')
    .fontSize(13)
    .fillColor(couleurs.encre900)
    .text(titre, MARGE, doc.y, { paragraphGap: 6 });
  if (lignes.length === 0) {
    doc.font('texte').fontSize(9).fillColor(couleurs.encre500).text(vide);
    doc.y += 24;
    return;
  }
  titres();
  const poser = (cellules: readonly Cellule[], police: string) => {
    if (doc.y + mesurer(cellules, police) > fin()) {
      doc.addPage();
      titres();
    }
    ligne(cellules, police);
  };
  for (const cellules of lignes) poser(cellules, 'texte');
  poser(total, 'gras');
  doc.y += 24;
}

function piedsDePage(doc: Doc, { mois, loueur }: Releve): void {
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    // Écrire dans la marge du bas ajouterait une page.
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 36;
    doc.font('texte').fontSize(8).fillColor(couleurs.encre500);
    doc.text(`${loueur} · ${formaterMois(mois)} · bougna.co`, MARGE, y, {
      width: largeurUtile(doc) - 60,
      height: 10,
      ellipsis: true,
    });
    doc.text(`${i + 1} / ${count}`, MARGE, y, { align: 'right', width: largeurUtile(doc) });
  }
}
