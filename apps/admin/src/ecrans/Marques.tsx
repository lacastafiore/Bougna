'use client';

import { type ReponseMarque, schemaCreationMarque } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useEnregistrerMarque, useMarques } from '@/api/requetes';
import { annoncer } from '@/composants/Annonces';
import { Champ } from '@/composants/Champ';
import { Badge, Chargement, EtatErreur } from '@/composants/Elements';
import { Fenetre } from '@/composants/Fenetre';
import { messageErreur } from '@/outils/messages';
import { simplifier } from '@/outils/formats';

/** Marques proposées aux loueurs, dans le formulaire d'annonce. */
export function Marques() {
  const { t } = useTranslation();
  const liste = useMarques();
  const [cherche, setCherche] = useState('');
  const [choix, setChoix] = useState<ReponseMarque | 'nouvelle' | null>(null);
  const affichage = useEnregistrerMarque();

  const trouvees = liste.data?.filter(({ nom }) =>
    simplifier(nom).includes(simplifier(cherche.trim())),
  );
  const basculer = ({ id, nom, actif }: ReponseMarque) =>
    affichage.mutate(
      { id, saisie: { actif: !actif } },
      {
        onSuccess: () => annoncer(t(actif ? 'marque.masquee' : 'marque.affichee', { nom })),
        onError: (erreur) => annoncer(messageErreur(erreur)),
      },
    );

  return (
    <>
      <header className="entete">
        <h1>{t('marque.titre')}</h1>
        <p className="discret">{t('marque.sousTitre')}</p>
      </header>
      <div className="page">
        <div className="page-outils">
          <div className="champ">
            <label htmlFor="cherche">{t('marque.chercher')}</label>
            <input
              id="cherche"
              type="search"
              autoComplete="off"
              value={cherche}
              onChange={(evenement) => setCherche(evenement.target.value)}
            />
          </div>
          <button type="button" className="bouton principal" onClick={() => setChoix('nouvelle')}>
            {t('marque.ajouter')}
          </button>
        </div>
        {liste.isPending ? (
          <Chargement />
        ) : !trouvees ? (
          <EtatErreur erreur={liste.error} reessayer={() => void liste.refetch()} />
        ) : trouvees.length === 0 ? (
          <p className="etat">{t('marque.aucune')}</p>
        ) : (
          <ul className="carte page-liste">
            {trouvees.map((marque) => (
              <li key={marque.id}>
                <span className="ligne-texte">
                  <b>{marque.nom}</b>
                  <small>{t('marque.annonces', { count: marque.nbAnnonces })}</small>
                </span>
                {!marque.actif && <Badge ton="gris">{t('marque.estMasquee')}</Badge>}
                <span className="actions">
                  <button
                    type="button"
                    className="bouton"
                    aria-label={`${t('marque.renommer')} ${marque.nom}`}
                    onClick={() => setChoix(marque)}
                  >
                    {t('marque.renommer')}
                  </button>
                  <button
                    type="button"
                    className="bouton"
                    aria-label={`${t(marque.actif ? 'marque.masquer' : 'marque.afficher')} ${marque.nom}`}
                    disabled={affichage.isPending}
                    onClick={() => basculer(marque)}
                  >
                    {t(marque.actif ? 'marque.masquer' : 'marque.afficher')}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {choix && (
        <Formulaire
          marque={choix === 'nouvelle' ? undefined : choix}
          fermer={() => setChoix(null)}
        />
      )}
    </>
  );
}

function Formulaire({ marque, fermer }: { marque?: ReponseMarque; fermer: () => void }) {
  const { t } = useTranslation();
  const [invalide, setInvalide] = useState<string>();
  const enregistrement = useEnregistrerMarque();

  function enregistrer(champs: FormData) {
    const lu = schemaCreationMarque.safeParse({ nom: champs.get('nom') });
    setInvalide(lu.error?.issues[0]?.message);
    if (!lu.success) return;
    enregistrement.mutate(
      { id: marque?.id, saisie: lu.data },
      {
        onSuccess: ({ nom }) => {
          annoncer(t(marque ? 'marque.renommee' : 'marque.ajoutee', { nom }));
          fermer();
        },
      },
    );
  }

  return (
    <Fenetre
      titre={marque ? t('marque.renommerTitre', { nom: marque.nom }) : t('marque.ajouter')}
      texte={
        marque ? t('marque.renommerTexte', { count: marque.nbAnnonces }) : t('marque.ajouterTexte')
      }
      valider={t(marque ? 'marque.renommer' : 'marque.ajouter')}
      enCours={enregistrement.isPending}
      erreur={enregistrement.error}
      envoyer={enregistrer}
      fermer={fermer}
    >
      <Champ
        nom="nom"
        libelle={t('marque.nom')}
        erreur={invalide}
        maxLength={60}
        autoComplete="off"
        defaultValue={marque?.nom}
      />
    </Fenetre>
  );
}
