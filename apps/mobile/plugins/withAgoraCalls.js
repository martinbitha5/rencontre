// Plugin de configuration Expo pour les appels Agora (react-native-agora).
//
// Le SDK Android d'Agora embarque l'extension de partage d'écran
// (io.agora.rtc:full-screen-sharing). Elle déclare les permissions
// FOREGROUND_SERVICE et FOREGROUND_SERVICE_MEDIA_PROJECTION et un service
// de type mediaProjection. Zola ne partage pas l'écran : sans ce retrait,
// Google Play exige une déclaration de service de premier plan à justifier,
// et l'app afficherait une capacité qu'elle n'utilise pas. Le module React
// Native n'y fait aucune référence (vérifié dans react-native-agora 4.6.4),
// l'exclure ne retire que cette extension.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// zola: agora sans partage d\'écran';

module.exports = function withAgoraCalls(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += `

${MARKER}
configurations.all {
    exclude group: 'io.agora.rtc', module: 'full-screen-sharing'
}
`;
    }
    return cfg;
  });
};
