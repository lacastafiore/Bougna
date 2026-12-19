import * as Location from 'expo-location';

const ATTENTE_MAX_MS = 15_000;

/** Trois décimales, soit une centaine de mètres : assez pour chercher autour de soi. */
const arrondir = (degres: number) => Math.round(degres * 1000) / 1000;

type EchecPosition = 'refusee' | 'indisponible';

async function lirePosition(
  accuracy: Location.Accuracy,
): Promise<Location.LocationObjectCoords | EchecPosition> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return 'refusee';
    // Sans signal, l'appareil peut chercher indéfiniment.
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy }),
      new Promise<null>((finir) => setTimeout(() => finir(null), ATTENTE_MAX_MS)),
    ]);
    return position?.coords ?? 'indisponible';
  } catch {
    return 'indisponible';
  }
}

/** Pour chercher. Elle n'est ni enregistrée, ni mise dans l'adresse de la page. */
export async function localiser(): Promise<{ lat: number; lng: number } | EchecPosition> {
  const coords = await lirePosition(Location.Accuracy.Balanced);
  if (typeof coords === 'string') return coords;
  return { lat: arrondir(coords.latitude), lng: arrondir(coords.longitude) };
}

/** Pour situer un véhicule : le point exact, que seuls les clients confirmés verront. */
export async function localiserVehicule(): Promise<
  { latitude: number; longitude: number } | EchecPosition
> {
  const coords = await lirePosition(Location.Accuracy.High);
  if (typeof coords === 'string') return coords;
  return { latitude: coords.latitude, longitude: coords.longitude };
}
