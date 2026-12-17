// Point d'entrée de l'app (17/12/2026). La tâche des appels entrants doit être
// définie avant tout le reste : Android peut lancer le JavaScript sans
// interface rien que pour elle, app fermée (src/services/callTask.ts).
import './src/services/callTask';
import 'expo-router/entry';
