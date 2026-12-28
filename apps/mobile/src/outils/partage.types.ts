/** Ce que l'utilisateur veut faire du fichier. */
export type ActionExport = 'enregistrer' | 'ouvrir' | 'partager';

/** Fichier à remettre à l'utilisateur. */
export interface FichierExporte {
  nom: string;
  type: 'text/csv' | 'application/pdf';
  contenu: string | Uint8Array<ArrayBuffer>;
}

/** « sans_application » : rien sur l'appareil ne sait ouvrir le fichier. */
export type ResultatExport = 'fait' | 'annule' | 'sans_application';
