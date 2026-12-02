'use strict';
/**
 * RC-33 (R1) — Privilegios REALES de la cuenta de aplicación `munierp_qa_app`.
 *
 * La suite L3 se ejecuta con `munierp_qa_setup`, que necesita `update` sobre toda la base porque cada caso
 * crea colecciones con prefijo propio. Por eso RC-33 no inspecciona la conexión de la suite: abre una
 * SEGUNDA conexión independiente y de solo lectura con `MUNICIPAL_QA_APP_URI` y evalúa `connectionStatus`.
 * Sin esa URI el caso queda PENDIENTE (nunca aprobado). Funciones puras: sin red ni controlador.
 */
const APP_USER = 'munierp_qa_app';
const DB = 'munierp_qa';
const AUDIT = 'municipal_audit_events';
const DESTRUCTIVE = Object.freeze(['remove', 'dropCollection', 'dropDatabase', 'dropIndex', 'renameCollectionSameDB',
  'collMod', 'convertToCapped', 'compact', 'anyAction', 'createUser', 'dropUser', 'grantRole', 'revokeRole',
  'createRole', 'dropRole', 'updateRole', 'changePassword', 'changeCustomData', 'enableSharding']);
/** Acciones de instalación: solo munierp_qa_setup puede tenerlas; la cuenta de aplicación nunca crea estructura. */
const SETUP_ONLY = Object.freeze(['createCollection', 'createIndex']);

const hostOf = (uri) => { try { return new URL(uri).hostname.toLowerCase(); } catch (_) { return ''; } };

/** El caso solo se ejecuta si se aporta la URI de la cuenta de aplicación. */
const appUriProvided = (env) => typeof env.MUNICIPAL_QA_APP_URI === 'string' && env.MUNICIPAL_QA_APP_URI.length > 0;

/**
 * La conexión debe ser la cuenta de aplicación, sobre munierp_qa y en el MISMO clúster QA autorizado que la suite.
 * @param {string} appUri @param {{ setupUri?: string, expectedHost?: string }} [options]
 */
function validateAppUri(appUri, { setupUri = '', expectedHost = '' } = {}) {
  const reasons = [];
  let url;
  try { url = new URL(appUri); } catch (_) { return { ok: false, reasons: ['MUNICIPAL_QA_APP_URI no es una URI válida'] }; }
  if (url.protocol !== 'mongodb+srv:') reasons.push('Se requiere mongodb+srv');
  if (decodeURIComponent(url.username) !== APP_USER) reasons.push(`La URI debe autenticarse como ${APP_USER}`);
  if (decodeURIComponent(url.pathname.replace(/^\//, '')) !== DB) reasons.push(`La URI debe nombrar la base ${DB}`);
  if (url.searchParams.get('authSource') !== 'admin') reasons.push('La URI debe usar authSource=admin');
  const host = url.hostname.toLowerCase();
  if (!host.endsWith('.mongodb.net')) reasons.push('El host debe ser de Atlas (*.mongodb.net)');
  if (!setupUri || host !== hostOf(setupUri)) reasons.push('El host debe coincidir con el clúster QA de MUNICIPAL_QA_URI');
  if (expectedHost && host !== expectedHost.toLowerCase()) reasons.push('El host no coincide con MUNICIPAL_QA_EXPECTED_HOST');
  if (setupUri && appUri === setupUri) reasons.push('La conexión de la aplicación debe ser independiente de la de la suite');
  return { ok: reasons.length === 0, reasons };
}

/** @param {{ authenticatedUsers?: any[], authenticatedUserRoles?: any[], authenticatedUserPrivileges?: any[] }} authInfo */
function evaluateAppPrivileges(authInfo) {
  const problems = [];
  const users = (authInfo && authInfo.authenticatedUsers) || [];
  if (users.length !== 1 || users[0].user !== APP_USER || users[0].db !== 'admin') problems.push(`La conexión no es exclusivamente ${APP_USER}@admin`);
  const privileges = (authInfo && authInfo.authenticatedUserPrivileges) || [];
  for (const { resource, actions = [] } of privileges) {
    const where = !resource ? 'recurso desconocido' : resource.cluster ? 'clúster' : resource.anyResource ? 'anyResource'
      : `${resource.db || '*'}.${resource.collection || '*'}`;
    if (!resource || resource.cluster || resource.anyResource || resource.db !== DB) problems.push(`Privilegio fuera de ${DB}: ${where}`);
    const destructive = actions.filter((a) => DESTRUCTIVE.includes(a));
    if (destructive.length) problems.push(`Acciones destructivas en ${where}: ${destructive.join(', ')}`);
    const setupOnly = actions.filter((a) => SETUP_ONLY.includes(a));
    if (setupOnly.length) problems.push(`Acciones de instalación en ${where}: ${setupOnly.join(', ')} (exclusivas de munierp_qa_setup)`);
  }
  // Acciones que aplican a la bitácora: privilegios sobre toda la base (o sin base) o sobre la colección canónica.
  const applies = (r) => r && (r.anyResource || r.cluster || ((r.db === DB || r.db === '') && (r.collection === '' || r.collection === AUDIT)));
  const audit = new Set(privileges.filter((p) => applies(p.resource)).flatMap((p) => p.actions || []));
  if (!audit.has('insert') || !audit.has('find')) problems.push(`La aplicación debe poder insertar y leer ${AUDIT}`);
  for (const forbidden of ['update', 'remove']) if (audit.has(forbidden)) problems.push(`La aplicación no debe tener ${forbidden} sobre ${AUDIT}`);
  return { ok: problems.length === 0, problems };
}

module.exports = { APP_USER, DB, AUDIT, DESTRUCTIVE, SETUP_ONLY, appUriProvided, validateAppUri, evaluateAppPrivileges, hostOf };
