import { encode } from 'uqr';

/** Dessiné dans le navigateur : le secret qu'il contient n'est envoyé à aucun service. */
export function QrCode({ contenu, libelle }: { contenu: string; libelle: string }) {
  const { data, size } = encode(contenu, { ecc: 'M', border: 4 });
  const trace = data
    .flatMap((ligne, y) => ligne.map((noir, x) => (noir ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return (
    <svg
      className="qr-code"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={libelle}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={trace} fill="#000" />
    </svg>
  );
}
