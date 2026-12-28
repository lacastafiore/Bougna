import { Role, ROLES_AGENT } from '@bougna/shared';

export interface EcranAdmin {
  cle:
    | 'identites'
    | 'annonces'
    | 'avis'
    | 'transactions'
    | 'versements'
    | 'litiges'
    | 'signalements'
    | 'marques'
    | 'agents'
    | 'messages'
    | 'parametres';
  chemin: string;
  roles: readonly Role[];
}

/**
 * Chaque rôle ne voit que ses écrans (arbitrage ÉTAPE 6). Ce n'est qu'un
 * affichage : l'API contrôle le rôle à chaque requête.
 */
export const ECRANS: readonly EcranAdmin[] = [
  { cle: 'identites', chemin: '/identites', roles: [Role.MODERATEUR, Role.ADMIN] },
  { cle: 'annonces', chemin: '/annonces', roles: [Role.MODERATEUR, Role.ADMIN] },
  { cle: 'avis', chemin: '/avis', roles: [Role.MODERATEUR, Role.ADMIN] },
  { cle: 'transactions', chemin: '/transactions', roles: [Role.FINANCE, Role.ADMIN] },
  { cle: 'versements', chemin: '/versements', roles: [Role.FINANCE, Role.ADMIN] },
  // Seul l'administrateur décide des sanctions.
  { cle: 'litiges', chemin: '/litiges', roles: [Role.ADMIN] },
  { cle: 'signalements', chemin: '/signalements', roles: [Role.ADMIN] },
  // Les référentiels relèvent de l'administrateur seul (section 13).
  { cle: 'marques', chemin: '/marques', roles: [Role.ADMIN] },
  { cle: 'agents', chemin: '/agents', roles: [Role.ADMIN] },
  { cle: 'messages', chemin: '/messages', roles: [Role.ADMIN] },
  { cle: 'parametres', chemin: '/parametres', roles: [Role.ADMIN] },
];

export const rolesAgent = (roles: readonly Role[]) => ROLES_AGENT.filter((r) => roles.includes(r));
export const estAgent = (roles: readonly Role[]) => rolesAgent(roles).length > 0;

export const ecransPermis = (roles: readonly Role[]) =>
  ECRANS.filter((ecran) => ecran.roles.some((role) => roles.includes(role)));

/** Écran d'une adresse, ou undefined hors des écrans connus. */
export const ecranDe = (chemin: string) =>
  ECRANS.find((ecran) => chemin === ecran.chemin || chemin.startsWith(`${ecran.chemin}/`));
