import * as Location from 'expo-location';

/** Trois décimales, soit une centaine de mètres : assez pour chercher autour de soi. */
const arrondir = (degres: number) => Math.round(degres * 1000) / 1000;

/** Position de l'appareil. Elle n'est ni enregistrée, ni mise dans l'adresse de la page. */
export async function localiser(): Promise<
  { lat: number; lng: number } | 'refusee' | 'indisponible'
> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return 'refusee';
    const { coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return { lat: arrondir(coords.latitude), lng: arrondir(coords.longitude) };
  } catch {
    return 'indisponible';
  }
}
