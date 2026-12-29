'use client';

import { type ReponseMoi, Role } from '@bougna/shared';
import { QueryClientProvider, useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import '@/i18n';
import { clientRequetes } from '@/api';
import { ErreurReseau } from '@/api/client';
import { useNombresVersements } from '@/api/finance';
import { type DomaineAttente, useNombreEnAttente } from '@/api/requetes';
import { demarrerSession, fermerSession, useSession } from '@/api/session';
import { type EcranAdmin, ecranDe, ecransPermis, rolesAgent } from '@/outils/acces';
import { messageErreur } from '@/outils/messages';
import { annoncer, Annonces } from './Annonces';
import { Connexion } from './Connexion';
import { ChangementTelephone } from './DoubleAuthentification';
import { Chargement, EtatErreur } from './Elements';
import { Icone } from './Icone';
import { Logo } from './Logo';

const INJOIGNABLE = new ErreurReseau();

/** Rien ne s'affiche avant que l'API ait confirmé la session et les rôles. */
export function Cadre({ children }: { children: ReactNode }) {
  const { statut, moi } = useSession();
  useEffect(() => void demarrerSession(), []);
  return (
    <QueryClientProvider client={clientRequetes}>
      {statut === 'chargement' && <Chargement />}
      {statut === 'injoignable' && (
        <EtatErreur erreur={INJOIGNABLE} reessayer={() => void demarrerSession()} />
      )}
      {(statut === 'visiteur' || statut === 'aVerifier') && <Connexion />}
      {statut === 'connecte' && moi && <Espace moi={moi}>{children}</Espace>}
      <Annonces />
    </QueryClientProvider>
  );
}

function Espace({ moi, children }: { moi: ReponseMoi; children: ReactNode }) {
  const { t } = useTranslation();
  const ecran = ecranDe(usePathname());
  const permis = ecransPermis(moi.roles);
  const [changement, setChangement] = useState(false);
  const sortie = useMutation({
    mutationFn: fermerSession,
    onError: (erreur) => annoncer(messageErreur(erreur)),
  });
  return (
    <div className="espace">
      <aside className="menu">
        <Link href="/" className="menu-logo" aria-label="Bougna">
          <Logo clair />
        </Link>
        <nav aria-label={t('navigation.principale')}>
          {permis.map((lien) => (
            <LienMenu key={lien.cle} ecran={lien} actif={lien === ecran} />
          ))}
        </nav>
        <div className="menu-pied">
          <p>
            <small>{t('navigation.connecte')}</small>
            <b>
              {moi.prenom} {moi.nom}
            </b>
            {rolesAgent(moi.roles)
              .map((role) => t(`roles.${role}`))
              .join(', ')}
          </p>
          <button
            type="button"
            onClick={() => setChangement(true)}
            aria-label={t('doubleAuthentification.titre')}
            title={t('doubleAuthentification.titre')}
          >
            <Icone nom="cle" />
            <span>{t('doubleAuthentification.titre')}</span>
          </button>
          <button
            type="button"
            onClick={() => sortie.mutate()}
            disabled={sortie.isPending}
            aria-label={t('commun.seDeconnecter')}
            title={t('commun.seDeconnecter')}
          >
            <Icone nom="sortie" />
            <span>{t('commun.seDeconnecter')}</span>
          </button>
        </div>
      </aside>
      <main className="contenu">
        {ecran && !permis.includes(ecran) ? (
          <div className="etat" role="alert">
            <p>{t('erreurs.accesRefuse')}</p>
            <Link href="/" className="bouton">
              {t('erreurs.revenirAccueil')}
            </Link>
          </div>
        ) : (
          children
        )}
      </main>
      {changement && <ChangementTelephone fermer={() => setChangement(false)} />}
    </div>
  );
}

/** Écrans où des dossiers attendent une décision. */
const FILES: Partial<Record<EcranAdmin['cle'], DomaineAttente | 'bookings'>> = {
  identites: 'kyc',
  annonces: 'vehicles',
  avis: 'reviews',
  litiges: 'disputes',
  signalements: 'reports',
  transactions: 'bookings',
};

function LienMenu({ ecran, actif }: { ecran: EcranAdmin; actif: boolean }) {
  const { t } = useTranslation();
  const roles = useSession((etat) => etat.moi)?.roles ?? [];
  // La finance voit les transactions, mais ne décide pas des absences.
  const decide = ecran.cle !== 'transactions' || roles.includes(Role.ADMIN);
  const dossiers = useNombreEnAttente(decide ? FILES[ecran.cle] : undefined);
  const versements = useNombresVersements(ecran.cle === 'versements');
  const nombre = versements
    ? versements.aVerser + versements.versementsEchoues + versements.remboursementsEchoues
    : dossiers;
  return (
    <Link href={ecran.chemin} aria-current={actif ? 'page' : undefined}>
      <Icone nom={ecran.cle} />
      <span>{t(`navigation.${ecran.cle}`)}</span>
      {!!nombre && (
        <span className="compteur" title={t('navigation.aTraiter', { nombre })}>
          {nombre}
        </span>
      )}
    </Link>
  );
}
