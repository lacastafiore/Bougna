import * as Location from 'expo-location';

const ATTENTE_MAX_MS = 15_000;

/** Trois décimales, soit une centaine de mètres : assez pour chercher autour de soi. */
const arrondir = (degres: number) => Math.round(degres * 1000) / 1000;

/** Position de l'appareil. Elle n'est ni enregistrée, ni mise dans l'adresse de la page. */
export async function localiser(): Promise<
  { lat: number; lng: number } | 'refusee' | 'indisponible'
> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return 'refusee';
    // Sans signal, l'appareil peut chercher indéfiniment.
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((finir) => setTimeout(() => finir(null), ATTENTE_MAX_MS)),
    ]);
    if (!position) return 'indisponible';
    const { coords } = position;
    return { lat: arrondir(coords.latitude), lng: arrondir(coords.longitude) };
  } catch {
    return 'indisponible';
  }
}
