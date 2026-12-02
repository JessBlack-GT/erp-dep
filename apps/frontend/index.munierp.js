/**
 * Entrada nativa de la variante MuniERP IA (F0). Comparte todo el código con YJ Nexo ERP y registra
 * la aplicación municipal con el mismo nombre que solicita MainActivity (app.json → "ERPSystem").
 * La selecciona Gradle para el flavor `munierp` (entryFile y BuildConfig.JS_MAIN_MODULE).
 */
import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import MunicipalStandaloneApp from './src/app/MunicipalStandaloneApp';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => MunicipalStandaloneApp);
