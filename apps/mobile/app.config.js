// Prolonge app.json, qui reste la source de la configuration.
//
// google-services.json (Firebase, push Android) n'est pas versionné. Sans lui,
// Expo refuse de lire la configuration (« Could not parse Expo config:
// android.googleServicesFile ») et Expo Go ne charge pas l'app, même sur iPhone.
// On ne déclare donc le fichier que s'il est présent, ou si EAS le fournit par
// la variable de fichier GOOGLE_SERVICES_JSON.
const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  const fromEas = process.env.GOOGLE_SERVICES_JSON;
  const local = path.join(__dirname, 'google-services.json');

  if (fromEas) {
    config.android = { ...config.android, googleServicesFile: fromEas };
  } else if (!fs.existsSync(local) && config.android) {
    delete config.android.googleServicesFile;
  }
  return config;
};
