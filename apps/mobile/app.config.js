/**
 * Complète app.json pour « expo start » seulement. Expo Go dessine son propre écran
 * de démarrage, avec l'icône et le nom du projet : on lui donne le logo entier, placé
 * là où l'application l'affiche ensuite. Une application installée garde app.json.
 */
module.exports = ({ config }) =>
  process.argv.includes('start')
    ? {
        ...config,
        name: 'Chargement…',
        icon: './assets/demarrage-expo-go.png',
        web: { ...config.web, name: config.name },
      }
    : {
        ...config,
        android: {
          ...config.android,
          // Fichier Firebase, hors de git : une variable de type fichier le donne à EAS.
          googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
        },
      };
