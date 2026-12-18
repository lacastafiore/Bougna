import { API_PREFIX } from '@bougna/shared';
import { couleurs, polices } from '@bougna/ui';

export default function Accueil() {
  return (
    <main style={{ padding: 48 }}>
      <h1
        style={{ fontFamily: `${polices.titre}, system-ui, sans-serif`, color: couleurs.bleu600 }}
      >
        Bougna — Back-office
      </h1>
      <p>Socle en place. Les écrans ADM-01 à ADM-05 arrivent à l&apos;étape 6.</p>
      <p style={{ color: couleurs.encre500 }}>API attendue sur {API_PREFIX}</p>
    </main>
  );
}
