/**
 * ============================================
 * ERP-SYSTEM - Servidor principal
 * ============================================
 * Inicia el servidor Express y gestiona la conexion a MongoDB.
 * ============================================
 */

const defaultApp = require('./app');
const { createApp } = require('./app');
const { connectDB } = require('./config/database');
const { logger } = require('./shared/utils/logger');

const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const EMPTY_MUNICIPAL_SEED = Object.freeze({ municipalities: [], dependencies: [], memberships: [] });

/**
 * C-01: único punto de montaje de la API municipal. Desactivada por defecto y rechazada en producción
 * (modules/municipal/activation.js). Si no se cumplen las condiciones, o la apertura falla, el ERP arranca
 * igual que siempre, sin la API municipal.
 */
async function resolveApp() {
  if (process.env.MUNICIPAL_API_ENABLED !== 'true') return defaultApp;
  const { buildMunicipalMount } = require('./modules/municipal/activation');
  try {
    const mount = await buildMunicipalMount({
      env: process.env,
      // QA autorizada: preflight de solo lectura, permisos y esquema; sin semillas (no escribe datos).
      openMongo: (env) => require('../scripts/municipal-atlas-qa.cjs').openAtlasQa({ env, seed: EMPTY_MUNICIPAL_SEED }),
    });
    if (!mount.router) {
      logger.warn('API municipal NO montada: ' + mount.reasons.join('; '));
      return defaultApp;
    }
    logger.info(`API municipal montada en /api/municipal/v1 (C-01, entorno ${process.env.MUNICIPAL_API_ENVIRONMENT}, persistencia ${mount.store})`);
    return createApp({ municipalRouter: mount.router });
  } catch (error) {
    logger.error('API municipal NO montada: la apertura de su persistencia falló');
    return defaultApp;
  }
}

async function startServer() {
  try {
    // Conectar a MongoDB Atlas
    await connectDB();
    await require('./modules/sales/sales.setup')();
    const app = await resolveApp();

    // Iniciar servidor
    const server = app.listen(PORT, () => {
      logger.info(`ERP-SYSTEM Backend ejecutandose en puerto ${PORT}`);
      logger.info(`Entorno: ${NODE_ENV}`);
      logger.info(`API disponible en: http://localhost:${PORT}/api/v1`);
    });

    // Manejo de errores no capturados
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection');
      server.close(() => process.exit(1));
    });

    process.on('uncaughtException', (err) => {
      logger.error('Uncaught Exception');
      server.close(() => process.exit(1));
    });

    // Cierre graceful
    process.on('SIGTERM', () => {
      logger.info('SIGTERM recibido. Cerrando servidor...');
      server.close(() => {
        logger.info('Servidor cerrado');
        process.exit(0);
      });
    });

    return server;
  } catch (error) {
    logger.error('Error al iniciar el servidor; verifique la configuración local');
    process.exit(1);
  }
}

startServer();
