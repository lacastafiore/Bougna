const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

// L'adresse de l'API est dans le .env à la racine du dépôt. Metro ne copie dans
// l'application que les variables EXPO_PUBLIC_*, jamais les secrets.
try {
  process.loadEnvFile(path.resolve(__dirname, '../../.env'));
} catch {
  // Pas de .env : les variables viennent de l'environnement (CI, EAS).
}

module.exports = getDefaultConfig(__dirname);
