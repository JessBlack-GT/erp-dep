'use strict';
/**
 * C-01 — Activación explícita de la API municipal en YJ Nexo ERP (desactivada por defecto).
 * La integración se prueba sobre createApp() del ERP con la identidad CENTRAL REAL (JWT +
 * requireCurrentUser); solo rbac.resolveAccess se sustituye con sinon porque consulta MongoDB.
 * La persistencia "mongo autorizada" se simula con el almacén en memoria y datos sintéticos:
 * no es una prueba contra MongoDB real (eso son las 22 pruebas L3, que siguen pendientes).
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'isolated-test-secret-not-for-deployment';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'isolated-refresh-secret-not-for-deployment';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const sinon = require('sinon');
const request = require('supertest');
const rbac = require('../../src/security/rbac');
const fx = require('../../src/modules/municipal/mocks/fixtures');
const { createMemoryStore } = require('../../src/modules/municipal/mocks/in-memory-store');
const { createMemoryStorage } = require('../../src/modules/municipal/storage/memory-storage');
const { resolveMunicipalActivation, buildMunicipalMount } = require('../../src/modules/municipal/activation');
const { createApp } = require('../../src/app');

const NOW = new Date('2026-12-02T12:00:00Z');
const QA_OK = Object.freeze({
  NODE_ENV: 'test',
  MUNICIPAL_API_ENABLED: 'true',
  MUNICIPAL_API_ENVIRONMENT: 'qa',
  MUNICIPAL_STORE: 'mongo',
  MUNICIPAL_QA_DATABASE: 'munierp_qa',
  MUNICIPAL_QA_URI: 'mongodb+srv://qa-user:fake@qa.example.invalid/munierp_qa',
  MUNICIPAL_QA_AUTHORIZED: '2026-12-01|Responsable QA|munierp_qa',
});
const LOCAL_OK = Object.freeze({ NODE_ENV: 'development', MUNICIPAL_API_ENABLED: 'true', MUNICIPAL_API_ENVIRONMENT: 'development', MUNICIPAL_STORE: 'memory' });

describe('C-01 — decisión de activación (desactivada por defecto)', () => {
  const decide = (env) => resolveMunicipalActivation(env, { now: NOW });

  it('sin MUNICIPAL_API_ENABLED, o con un valor distinto de "true", no monta nada', () => {
    for (const value of [undefined, '', 'false', '1', 'TRUE', 'yes']) {
      const d = decide({ ...QA_OK, MUNICIPAL_API_ENABLED: value });
      assert.strictEqual(d.mount, false, String(value));
      assert.match(d.reasons[0], /desactivada por defecto/);
    }
  });

  it('producción se rechaza siempre, aunque todo lo demás sea válido', () => {
    for (const env of [{ ...QA_OK, NODE_ENV: 'production' }, { ...LOCAL_OK, NODE_ENV: 'production' }]) {
      const d = decide(env);
      assert.strictEqual(d.mount, false);
      assert.ok(d.reasons.some((r) => /production/.test(r)));
    }
  });

  it('exige declarar el entorno: qa, development o test', () => {
    for (const environment of [undefined, '', 'prod', 'production', 'staging', 'QA']) {
      const d = decide({ ...QA_OK, MUNICIPAL_API_ENVIRONMENT: environment });
      assert.strictEqual(d.mount, false, String(environment));
      assert.ok(d.reasons.some((r) => /MUNICIPAL_API_ENVIRONMENT/.test(r)));
    }
  });

  it('mongo solo con la guardia de QA aprobada (munierp_qa, URI y autorización propias)', () => {
    assert.deepStrictEqual(decide(QA_OK), { mount: true, store: 'mongo', reasons: [] });
    for (const patch of [
      { MUNICIPAL_QA_DATABASE: 'yj_nexo' },
      { MUNICIPAL_QA_URI: '' },
      { MUNICIPAL_QA_URI: 'mongodb+srv://u:p@h.example.invalid/produccion' },
      { MUNICIPAL_QA_AUTHORIZED: '' },
      { MUNICIPAL_QA_AUTHORIZED: '2099-01-01|Responsable QA|munierp_qa' },
      { SALES_QA_DATABASE: 'munierp_qa' },
    ]) {
      const d = decide({ ...QA_OK, ...patch });
      assert.strictEqual(d.mount, false, JSON.stringify(patch));
      assert.ok(d.reasons.some((r) => r.startsWith('Guardia de QA:')), JSON.stringify(patch));
    }
  });

  it('la memoria sintética solo se admite en local (development/test) y nunca en qa ni en Render', () => {
    assert.deepStrictEqual(decide(LOCAL_OK), { mount: true, store: 'memory', reasons: [] });
    assert.strictEqual(decide({ ...LOCAL_OK, MUNICIPAL_API_ENVIRONMENT: 'qa' }).mount, false);
    assert.strictEqual(decide({ ...LOCAL_OK, RENDER: 'true' }).mount, false);
    assert.strictEqual(decide({ ...LOCAL_OK, MUNICIPAL_STORE: undefined }).mount, false);
  });
});

describe('C-01 — composición del montaje', () => {
  it('desactivada: no abre persistencia ni crea router', async () => {
    const openMongo = sinon.spy();
    const m = await buildMunicipalMount({ env: {}, openMongo, now: NOW });
    assert.strictEqual(m.router, null);
    assert.strictEqual(openMongo.called, false);
  });

  it('producción: no abre persistencia aunque esté habilitada', async () => {
    const openMongo = sinon.spy();
    const m = await buildMunicipalMount({ env: { ...QA_OK, NODE_ENV: 'production' }, openMongo, now: NOW });
    assert.strictEqual(m.router, null);
    assert.strictEqual(openMongo.called, false);
  });

  it('mongo autorizada sin función de apertura con preflight: no monta', async () => {
    const m = await buildMunicipalMount({ env: QA_OK, now: NOW });
    assert.strictEqual(m.router, null);
    assert.match(m.reasons[0], /preflight/);
  });

  it('mongo autorizada: abre una sola vez con el entorno recibido y devuelve el router y su cierre', async () => {
    const close = sinon.spy();
    const openMongo = sinon.fake.resolves({ store: createMemoryStore(), storage: createMemoryStorage(), close });
    const m = await buildMunicipalMount({ env: QA_OK, openMongo, now: NOW });
    assert.strictEqual(typeof m.router, 'function');
    assert.strictEqual(openMongo.callCount, 1);
    assert.strictEqual(openMongo.firstCall.args[0], QA_OK);
    await m.close();
    assert.strictEqual(close.callCount, 1);
  });

  it('el router conserva su salvaguarda: en producción no se crea aunque se le pase el control', () => {
    const { createMunicipalRouter } = require('../../src/modules/municipal/http/municipal.router');
    assert.throws(() => createMunicipalRouter({ service: {}, store: {}, identity: [(q, s, n) => n()], environment: 'production' }), /deshabilitada en producción/);
  });
});

describe('C-01 — API municipal montada en el ERP con la identidad central real', () => {
  let stub;
  let app;
  const REVOKED = fx.oid(216);
  const INACTIVE = fx.oid(215);
  const access = (id, role = 'user', sessionVersion = 0) => {
    const a = { id, email: `${id}@example.org`, role, permissions: role === 'superadmin' ? [...rbac.PERMISSIONS] : [], isSuperadmin: role === 'superadmin', roleActive: true };
    Object.defineProperty(a, 'sessionVersion', { value: sessionVersion });
    return a;
  };
  const token = (user, extra = {}, options = {}) =>
    jwt.sign({ id: fx.USERS[user] || user, sv: 0, kind: 'access', ...extra }, process.env.JWT_SECRET, { expiresIn: '15m', ...options });
  const as = (user, extra, options) => ({ Authorization: `Bearer ${token(user, extra, options)}` });

  before(async () => {
    const memberships = fx.buildMemberships(NOW);
    memberships.push({ ...memberships.find((m) => m.role === 'TITULAR_DEPENDENCIA'), id: fx.oid(390), userId: INACTIVE });
    memberships.push({ ...memberships.find((m) => m.role === 'TITULAR_DEPENDENCIA'), id: fx.oid(391), userId: REVOKED });
    const store = createMemoryStore({ municipalities: fx.MUNICIPALITIES, dependencies: fx.buildDependencies(), citizens: fx.buildCitizens(), memberships });
    const directory = new Map(Object.entries(fx.USERS).map(([k, id]) => [id, access(id, k === 'u_super_erp' ? 'superadmin' : 'user')]));
    directory.set(REVOKED, access(REVOKED, 'user', 3));
    stub = sinon.stub(rbac, 'resolveAccess').callsFake(async (id) => directory.get(id) || null);
    const mount = await buildMunicipalMount({ env: QA_OK, now: NOW, openMongo: async () => ({ store, storage: createMemoryStorage() }) });
    app = createApp({ municipalRouter: mount.router });
  });
  after(() => stub.restore());

  const get = (path, headers = {}) => request(app).get('/api/municipal/v1' + path).set(headers);

  it('JWT: sin token, inválido, expirado o de refresco → 401', async () => {
    await get('/me/memberships').expect(401);
    await get('/me/memberships', { Authorization: 'Bearer no.es.jwt' }).expect(401);
    await get('/me/memberships', as('u_tit_obp', {}, { expiresIn: -10 })).expect(401);
    await get('/me/memberships', as('u_tit_obp', { kind: 'refresh' })).expect(401);
  });

  it('usuario inactivo en el ERP (aun con membresía) y sesión revocada → 401', async () => {
    await get('/municipalities/SJH/requests', as(INACTIVE)).expect(401);
    await get('/municipalities/SJH/requests', as(REVOKED)).expect(401);
  });

  it('membresía: vacía sin ella; el superadmin del ERP no obtiene acceso municipal', async () => {
    assert.deepStrictEqual((await get('/me/memberships', as('u_reg')).expect(200)).body.data, []);
    assert.strictEqual((await get('/me/memberships', as('u_tit_obp')).expect(200)).body.data.length, 1);
    await get('/municipalities/SJH/requests', as('u_super_erp')).expect(403);
    await get('/municipalities/SJH/requests', as('u_tit_obp', { role: 'superadmin', permissions: ['municipal.requests.read'] })).expect(200);
    await get('/municipalities/SJH/requests', as('u_reg', { role: 'superadmin', permissions: ['municipal.requests.read'] })).expect(403);
  });

  it('aislamiento entre municipios: cada membresía solo ve su municipio', async () => {
    await get('/municipalities/SJH/requests', as('u_tit_obp')).expect(200);
    await get('/municipalities/ZZZ/requests', as('u_tit_obp')).expect(403);
    await get('/municipalities/ZZZ/requests', as('u_zzz_tit_obp')).expect(200);
    await get('/municipalities/SJH/requests', as('u_zzz_tit_obp')).expect(403);
  });

  it('protecciones globales del ERP aplican a la API municipal y el ERP no cambia', async () => {
    const r = await get('/me/memberships', as('u_tit_obp')).expect(200);
    assert.strictEqual(r.headers['x-content-type-options'], 'nosniff');
    assert.strictEqual(typeof r.headers['ratelimit-remaining'], 'string');
    await request(app).get('/api/v1/health').expect(200);
    const ready = await request(app).get('/api/v1/ready');
    assert.strictEqual(ready.headers['ratelimit-remaining'], undefined);
    await request(app).get('/api/v1/customers').expect(401);
    await request(app).get('/api/v1/sales').expect(401);
  });
});
