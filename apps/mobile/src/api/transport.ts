import { ErreurReseau } from './erreurs';

export interface Requete {
  methode: string;
  url: string;
  enTetes: Record<string, string>;
  /** Texte JSON, ou formulaire pour l'envoi d'un fichier. */
  corps?: string | FormData;
  /** La réponse est un fichier (PDF) : elle est rendue en octets. */
  fichier?: boolean;
}

export interface Reponse {
  statut: number;
  corps: unknown;
}

export type Transport = (requete: Requete) => Promise<Reponse>;

const DELAI_MS = 20_000;
/** Une photo peut être longue à envoyer sur un réseau mobile. */
const DELAI_FICHIER_MS = 120_000;

/**
 * La lecture d'une réponse retire la marque UTF-8 du début. Sans elle, Excel lit mal
 * les accents d'un CSV.
 */
const avecMarqueUtf8 = (csv: string) => `\ufeff${csv.replace(/^\ufeff/, '')}`;

export function lireCorps(texte: string, type: string | null): unknown {
  if (!texte) return null;
  if (type?.startsWith('text/csv')) return avecMarqueUtf8(texte);
  try {
    return JSON.parse(texte);
  } catch {
    return null;
  }
}

/** Un refus arrive en JSON, même quand un fichier était attendu. */
export function lireFichier(statut: number, octets: ArrayBuffer | null, type: string | null) {
  if (statut >= 200 && statut < 300) return new Uint8Array(octets ?? new ArrayBuffer(0));
  return lireCorps(octets ? new TextDecoder().decode(octets) : '', type);
}

/**
 * XMLHttpRequest plutôt que fetch : le fetch d'Expo n'envoie pas un fichier
 * désigné par son adresse sur le téléphone ({ uri, name, type }).
 */
export const envoyer: Transport = ({ methode, url, enTetes, corps, fichier }) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(methode, url);
    xhr.withCredentials = true;
    if (fichier) xhr.responseType = 'arraybuffer';
    xhr.timeout = corps instanceof FormData ? DELAI_FICHIER_MS : DELAI_MS;
    for (const [nom, valeur] of Object.entries(enTetes)) xhr.setRequestHeader(nom, valeur);
    const echouer = () => reject(new ErreurReseau());
    xhr.onerror = echouer;
    xhr.ontimeout = echouer;
    xhr.onabort = echouer;
    xhr.onload = () => {
      const type = xhr.getResponseHeader('Content-Type');
      const corpsLu = fichier
        ? lireFichier(xhr.status, xhr.response as ArrayBuffer | null, type)
        : lireCorps(xhr.responseText, type);
      resolve({ statut: xhr.status, corps: corpsLu });
    };
    xhr.send(corps ?? null);
  });
