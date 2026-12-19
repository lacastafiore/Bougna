/** Ce que l'utilisateur veut faire du fichier. */
export type ActionExport = 'enregistrer' | 'ouvrir' | 'partager';

/** « sans_application » : rien sur l'appareil ne sait ouvrir le fichier. */
export type ResultatExport = 'fait' | 'annule' | 'sans_application';
