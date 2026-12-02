// @ts-check
'use strict';
/**
 * C-01 — Activación explícita de la API municipal dentro de YJ Nexo ERP (desactivada por defecto).
 *
 * Es el ÚNICO punto por el que el ERP (server.js) puede montar `/api/municipal/v1`. Sin todas las
 * condiciones siguientes no se monta nada y el ERP se comporta exactamente igual que antes:
 *   1. `MUNICIPAL_API_ENABLED=true` (valor exacto).
 *   2. `NODE_ENV` distinto de `production`: en producción C-01 sigue sin autorizarse y se rechaza siempre
 *      (además, el router mantiene su propia salvaguarda `allowProduction:false`).
 *   3. `MUNICIPAL_API_ENVIRONMENT` declarado de forma explícita: `qa`, `development` o `test`.
 *   4. Persistencia válida:
 *      - `mongo`: solo con la guardia de QA aprobada (`munierp_qa` exclusiva, autorización propia,
 *        URI de QA; persistence/qa-guard.js) y apertura con preflight inyectada por el llamador.
 *      - `memory` (datos sintéticos en memoria): solo en `development`/`test` y nunca en Render.
 *
 * La identidad es SIEMPRE la del ERP (erpIdentityMiddlewares: JWT, usuario activo y versión de sesión)
 * y las altas de membresía consultan rbac.resolveAccess (erpUserLookup). No hay identidad sintética.
 * Un rechazo nunca derriba el ERP: se informa el motivo y el ERP arranca sin la API municipal.
 */
const { checkQaPersistence } = require('./persistence/qa-guard');

const ENVIRONMENTS = new Set(['qa', 'development', 'test']);

/**
 * @param {Record<string, string|undefined>} env
 * @param {{ now?: Date }} [options]
 * @returns {{ mount: boolean, store: 'mongo'|'memory'|null, reasons: string[] }}
 */
function resolveMunicipalActivation(env, { now = new Date() } = {}) {
  if (env.MUNICIPAL_API_ENABLED !== 'true') return { mount: false, store: null, reasons: ['MUNICIPAL_API_ENABLED no es "true" (desactivada por defecto)'] };
  const reasons = [];
  if (env.NODE_ENV === 'production') reasons.push('NODE_ENV=production: C-01 no está autorizado en producción');
  const environment = env.MUNICIPAL_API_ENVIRONMENT || '';
  if (!ENVIRONMENTS.has(environment)) reasons.push('MUNICIPAL_API_ENVIRONMENT debe declararse como "qa", "development" o "test"');
  const store = env.MUNICIPAL_STORE === 'mongo' ? 'mongo' : env.MUNICIPAL_STORE === 'memory' ? 'memory' : null;
  if (!store) reasons.push('MUNICIPAL_STORE debe ser "mongo" (QA autorizada) o "memory" (local sintético)');
  if (store === 'mongo') {
    const verdict = checkQaPersistence(env, { now });
    if (!verdict.allowed) reasons.push(...verdict.reasons.map((r) => 'Guardia de QA: ' + r));
  }
  if (store === 'memory') {
    if (environment === 'qa') reasons.push('La memoria sintética no se admite en el entorno qa');
    if (env.RENDER === 'true') reasons.push('La memoria sintética no se admite en Render');
  }
  return reasons.length ? { mount: false, store, reasons } : { mount: true, store, reasons: [] };
}

/**
 * Compone el router municipal con la identidad del ERP si la activación lo permite.
 * @param {{ env: Record<string, string|undefined>, openMongo?: (env: Record<string, string|undefined>) => Promise<{ store: any, storage: any, close?: Function }>,
 *   identity?: Function[], userLookup?: Function, now?: Date }} deps
 * @returns {Promise<{ router: any|null, store: string|null, reasons: string[], close: () => Promise<void> }>}
 */
async function buildMunicipalMount({ env, openMongo, identity, userLookup, now }) {
  const decision = resolveMunicipalActivation(env, { now });
  const none = async () => {};
  if (!decision.mount) return { router: null, store: decision.store, reasons: decision.reasons, close: none };
  let persistence;
  if (decision.store === 'mongo') {
    if (typeof openMongo !== 'function') return { router: null, store: 'mongo', reasons: ['Falta la apertura MongoDB con preflight'], close: none };
    persistence = await openMongo(env);
  } else {
    const { createMemoryStore } = require('./mocks/in-memory-store');
    const { createMemoryStorage } = require('./storage/memory-storage');
    persistence = { store: createMemoryStore(), storage: createMemoryStorage() };
  }
  const { createMunicipalRouter } = require('./http/municipal.router');
  const { erpIdentityMiddlewares, erpUserLookup } = require('./http/erp-identity');
  const { createMunicipalService } = require('./application/municipal.service');
  const service = createMunicipalService({ store: persistence.store, storage: persistence.storage, userLookup: userLookup || erpUserLookup() });
  const router = createMunicipalRouter({
    service, store: persistence.store, identity: identity || erpIdentityMiddlewares(),
    environment: env.NODE_ENV, allowProduction: false,
  });
  const close = typeof persistence.close === 'function' ? async () => { await persistence.close(); } : none;
  return { router, store: decision.store, reasons: [], close };
}

module.exports = { resolveMunicipalActivation, buildMunicipalMount };
