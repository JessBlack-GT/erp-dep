'use strict';
/* RC-33 (R1): validación de la conexión independiente y evaluación de privilegios de munierp_qa_app (sin red). */
const assert = require('assert');
const { validateAppUri, evaluateAppPrivileges, appUriProvided, AUDIT } = require('./repository-contract/app-privileges');
const { CASES } = require('./repository-contract/cases');

const HOST = 'cluster0.qaqaqa.mongodb.net';
const SETUP = `mongodb+srv://munierp_qa_setup:s@${HOST}/munierp_qa?authSource=admin`;
const APP = `mongodb+srv://munierp_qa_app:a@${HOST}/munierp_qa?authSource=admin`;

const user = { user: 'munierp_qa_app', db: 'admin' };
const priv = (db, collection, actions) => ({ resource: { db, collection }, actions });
/** Rol de aplicación correcto: lectura y alta en toda la base; update solo en colecciones de trabajo. */
const goodApp = () => ({
  authenticatedUsers: [user],
  authenticatedUserRoles: [{ role: 'munierp_qa_app', db: 'admin' }],
  authenticatedUserPrivileges: [
    priv('munierp_qa', '', ['find', 'insert', 'listCollections', 'listIndexes']),
    priv('munierp_qa', 'municipal_requests', ['update']),
    priv('munierp_qa', 'municipal_memberships', ['update']),
  ],
});

describe('RC-33 (R1) — conexión independiente de la cuenta de aplicación', () => {
  it('acepta munierp_qa_app sobre munierp_qa en el mismo clúster QA que la suite', () => {
    assert.deepStrictEqual(validateAppUri(APP, { setupUri: SETUP }), { ok: true, reasons: [] });
    assert.strictEqual(validateAppUri(APP, { setupUri: SETUP, expectedHost: HOST }).ok, true);
  });

  for (const [label, uri, opts] of [
    ['otro clúster (p. ej. el productivo)', `mongodb+srv://munierp_qa_app:a@cluster0.prodxx.mongodb.net/munierp_qa?authSource=admin`, {}],
    ['host esperado distinto', APP, { expectedHost: 'cluster0.otro.mongodb.net' }],
    ['otra base', `mongodb+srv://munierp_qa_app:a@${HOST}/yj_nexo?authSource=admin`, {}],
    ['otro usuario', `mongodb+srv://munierp_qa_setup:a@${HOST}/munierp_qa?authSource=admin`, {}],
    ['sin authSource=admin', `mongodb+srv://munierp_qa_app:a@${HOST}/munierp_qa`, {}],
    ['no es mongodb+srv', `mongodb://munierp_qa_app:a@${HOST}/munierp_qa?authSource=admin`, {}],
    ['host fuera de Atlas', 'mongodb+srv://munierp_qa_app:a@db.example.invalid/munierp_qa?authSource=admin', {}],
    ['misma URI que la suite', SETUP, {}],
    ['URI inválida', 'no-es-una-uri', {}],
  ]) {
    it(`rechaza: ${label}`, () => {
      const r = validateAppUri(uri, { setupUri: SETUP, ...opts });
      assert.strictEqual(r.ok, false);
      assert.ok(r.reasons.length > 0);
    });
  }

  it('sin URI de aplicación el caso no se considera disponible (queda PENDIENTE)', () => {
    for (const env of [{}, { MUNICIPAL_QA_APP_URI: '' }, { MUNICIPAL_QA_APP_URI: undefined }]) assert.strictEqual(appUriProvided(env), false);
    assert.strictEqual(appUriProvided({ MUNICIPAL_QA_APP_URI: APP }), true);
    const rc33 = CASES.find((c) => c.id === 'RC-33');
    assert.strictEqual(rc33.requires.env, 'MUNICIPAL_QA_APP_URI');
    assert.strictEqual(rc33.requires.check, appUriProvided);
  });
});

describe('RC-33 (R1) — privilegios efectivos de munierp_qa_app', () => {
  it('aprueba el rol correcto: insert y find en la bitácora, update solo en colecciones de trabajo', () => {
    assert.deepStrictEqual(evaluateAppPrivileges(goodApp()), { ok: true, problems: [] });
  });

  const mutate = (fn) => { const info = goodApp(); fn(info); return evaluateAppPrivileges(info); };
  for (const [label, fn, pattern] of [
    ['update sobre toda la base (alcanza la bitácora)', (i) => i.authenticatedUserPrivileges[0].actions.push('update'), /update sobre municipal_audit_events/],
    ['update sobre municipal_audit_events', (i) => i.authenticatedUserPrivileges.push(priv('munierp_qa', AUDIT, ['update'])), /update sobre municipal_audit_events/],
    ['remove sobre municipal_audit_events', (i) => i.authenticatedUserPrivileges.push(priv('munierp_qa', AUDIT, ['remove'])), /remove sobre municipal_audit_events/],
    ['remove sobre otra colección', (i) => i.authenticatedUserPrivileges.push(priv('munierp_qa', 'municipal_requests', ['remove'])), /destructivas/],
    ['dropCollection', (i) => i.authenticatedUserPrivileges.push(priv('munierp_qa', 'municipal_requests', ['dropCollection'])), /destructivas/],
    ['dropDatabase', (i) => i.authenticatedUserPrivileges[0].actions.push('dropDatabase'), /destructivas/],
    ['collMod', (i) => i.authenticatedUserPrivileges[0].actions.push('collMod'), /destructivas/],
    ['createUser (gestión de cuentas)', (i) => i.authenticatedUserPrivileges[0].actions.push('createUser'), /destructivas/],
    ['createCollection sobre toda la base', (i) => i.authenticatedUserPrivileges[0].actions.push('createCollection'), /instalación.*createCollection/],
    ['createCollection sobre una colección', (i) => i.authenticatedUserPrivileges.push(priv('munierp_qa', 'municipal_requests', ['createCollection'])), /instalación.*createCollection/],
    ['createIndex sobre toda la base', (i) => i.authenticatedUserPrivileges[0].actions.push('createIndex'), /instalación.*createIndex/],
    ['createIndex sobre municipal_audit_events', (i) => i.authenticatedUserPrivileges.push(priv('munierp_qa', AUDIT, ['createIndex'])), /instalación.*createIndex/],
    ['privilegio sobre otra base', (i) => i.authenticatedUserPrivileges.push(priv('yj_nexo', '', ['find'])), /fuera de munierp_qa/],
    ['privilegio de clúster', (i) => i.authenticatedUserPrivileges.push({ resource: { cluster: true }, actions: ['serverStatus'] }), /fuera de munierp_qa/],
    ['anyResource', (i) => i.authenticatedUserPrivileges.push({ resource: { anyResource: true }, actions: ['find'] }), /fuera de munierp_qa/],
    ['sin insert en la bitácora', (i) => { i.authenticatedUserPrivileges[0].actions = ['find', 'listCollections', 'listIndexes']; }, /insertar y leer/],
    ['otro usuario autenticado', (i) => { i.authenticatedUsers = [{ user: 'munierp_qa_setup', db: 'admin' }]; }, /exclusivamente munierp_qa_app/],
    ['varios usuarios autenticados', (i) => { i.authenticatedUsers.push({ user: 'otro', db: 'admin' }); }, /exclusivamente munierp_qa_app/],
    ['sin información de autenticación', (i) => { i.authenticatedUsers = []; i.authenticatedUserPrivileges = []; }, /exclusivamente munierp_qa_app/],
  ]) {
    it(`rechaza: ${label}`, () => {
      const r = mutate(fn);
      assert.strictEqual(r.ok, false);
      assert.ok(r.problems.some((p) => pattern.test(p)), r.problems.join('; '));
    });
  }

  it('el rol de instalación (update en toda la base) nunca supera RC-33', () => {
    const setup = {
      authenticatedUsers: [{ user: 'munierp_qa_setup', db: 'admin' }],
      authenticatedUserPrivileges: [priv('munierp_qa', '', ['find', 'insert', 'update', 'listCollections', 'listIndexes', 'createCollection', 'createIndex'])],
    };
    const r = evaluateAppPrivileges(setup);
    assert.strictEqual(r.ok, false);
    assert.ok(r.problems.some((p) => /update sobre municipal_audit_events/.test(p)));
  });
});
