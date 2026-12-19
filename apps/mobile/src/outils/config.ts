import Constants from 'expo-constants';
import { Platform } from 'react-native';

function lireAdresseApi(): string {
  const adresse = process.env.EXPO_PUBLIC_API_URL;
  if (!adresse) throw new Error('EXPO_PUBLIC_API_URL est obligatoire (voir .env.example).');
  return depuisAppareil(adresse);
}

/**
 * Sur un téléphone en développement, « localhost » désigne le téléphone : l'API et
 * les photos sont sur l'ordinateur qui sert l'application.
 */
export function depuisAppareil(adresse: string): string {
  const ordinateur = Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && Platform.OS !== 'web' && ordinateur) {
    return adresse.replace('//localhost', `//${ordinateur}`);
  }
  return adresse;
}

export const ADRESSE_API = lireAdresseApi();
export const EST_WEB = Platform.OS === 'web';
