/**
 * Position montrée avant réservation, à 0,01 degré près (environ 1,1 km au Gabon). Les distances et le rayon de recherche
 * sont calculés sur ce même point : sinon, des recherches répétées suffiraient à
 * retrouver la position exacte du véhicule.
 */
export function positionApproximative(position: { latitude: number; longitude: number }) {
  const arrondir = (valeur: number) => Number(valeur.toFixed(2));
  return {
    latitude: arrondir(position.latitude),
    longitude: arrondir(position.longitude),
  };
}
