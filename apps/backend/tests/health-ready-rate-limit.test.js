const assert = require('node:assert/strict');
const { describe, it, beforeEach, afterEach } = require('mocha');
const sinon = require('sinon');
const request = require('supertest');
const { config } = require('../src/config/environment');
const auth = require('../src/modules/auth/auth.service');
const { logger } = require('../src/shared/utils/logger');

// Render sondea GET /api/v1/ready cada pocos segundos desde un origen fijo. Si la sonda cuenta para el
// limitador global (100/15 min por IP), lo agota en ~8 min y el health check recibe 429
// (Diagnostico_Health_Check_429_YJ_Nexo). Solo esa sonda exacta queda fuera del limitador global.
describe('Health check /api/v1/ready y limitador global', () => {
  const paths = ['../src/app', '../src/routes', '../src/modules/auth/auth.routes', '../src/middleware/rateLimiter'].map(
    require.resolve,
  );
  const PROBE_IP = '203.0.113.60';
  let saved, hops, max;

  beforeEach(() => {
    hops = config.trustProxyHops;
    max = process.env.RATE_LIMIT_MAX;
    saved = paths.map((path) => require.cache[path]);
    paths.forEach((path) => delete require.cache[path]);
    sinon.stub(logger, 'info');
  });
  afterEach(() => {
    config.trustProxyHops = hops;
    if (max === undefined) delete process.env.RATE_LIMIT_MAX;
    else process.env.RATE_LIMIT_MAX = max;
    paths.forEach((path, index) => {
      if (saved[index]) require.cache[path] = saved[index];
      else delete require.cache[path];
    });
    sinon.restore();
  });

  // Igual que en Render: un salto de proxy de confianza y un cupo global reducido a 2 para la prueba.
  function appWith(limit = '2') {
    config.trustProxyHops = 1;
    process.env.RATE_LIMIT_MAX = limit;
    return require('../src/app');
  }
  const probe = (app, url = '/api/v1/ready') => request(app).get(url).set('X-Forwarded-For', PROBE_IP);

  it('T-1: las sondas repetidas de GET /api/v1/ready nunca reciben 429', async () => {
    const app = appWith();
    let res;
    for (let i = 0; i < 10; i++) {
      res = await probe(app);
      assert.notEqual(res.status, 429, `sonda ${i + 1} limitada`);
      // Se conserva la comprobación real de MongoDB: sin conexión en pruebas, 503 not_ready.
      assert.equal(res.status, 503);
      assert.deepEqual(res.body, { success: false, status: 'not_ready' });
    }
    // La sonda no pasa por el contador global: no recibe cabeceras RateLimit-*.
    assert.equal(res.headers['ratelimit-remaining'], undefined);
  });

  it('T-2: las sondas no consumen el cupo global de las rutas comerciales de la misma IP', async () => {
    const app = appWith();
    for (let i = 0; i < 10; i++) await probe(app);
    await probe(app, '/api/v1/customers').expect(401);
    await probe(app, '/api/v1/sales').expect(401);
    await probe(app, '/api/v1/customers').expect(429);
  });

  it('T-3: /api/v1/health conserva el límite global aunque se alterne con /ready', async () => {
    const app = appWith();
    const first = await probe(app, '/api/v1/health').expect(200);
    assert.equal(first.headers['ratelimit-limit'], '2');
    await probe(app);
    await probe(app, '/api/v1/health').expect(200);
    await probe(app, '/api/v1/health').expect(429);
    // Otra IP reenviada conserva su propio cupo; la exclusión no depende de la IP.
    await request(app).get('/api/v1/health').set('X-Forwarded-For', '203.0.113.61').expect(200);
  });

  for (const [method, url] of [
    ['post', '/api/v1/ready'],
    ['head', '/api/v1/ready'],
    ['get', '/api/v1/ready/'],
    ['get', '/api/v1/READY'],
    ['get', '/api/v1/ready/x'],
    ['get', '/api/v1/readyz'],
    ['get', '/api/ready'],
  ]) {
    it(`T-4: ${method.toUpperCase()} ${url} no queda excluido y sigue contando`, async () => {
      const app = appWith();
      const call = () => request(app)[method](url).set('X-Forwarded-For', PROBE_IP);
      const a = await call();
      const b = await call();
      assert.notEqual(a.status, 429);
      assert.notEqual(b.status, 429);
      await call().expect(429);
    });
  }

  it('T-5: la query no rompe la exclusión de GET /api/v1/ready', async () => {
    const app = appWith();
    for (let i = 0; i < 5; i++) {
      const res = await probe(app, `/api/v1/ready?probe=${i}`);
      assert.equal(res.status, 503);
    }
    await probe(app, '/api/v1/customers').expect(401);
  });

  it('T-6: login y recuperación mantienen 5 intentos aunque /ready se sondee sin límite', async () => {
    const app = appWith('1000');
    sinon.stub(console, 'error');
    const login = sinon.stub(auth, 'login').resolves({ user: {} });
    const forgot = sinon.stub(auth, 'forgotPassword').resolves({ success: true });
    for (let i = 0; i < 20; i++) await probe(app);
    const attempt = () => request(app).post('/api/v1/auth/login').set('X-Forwarded-For', PROBE_IP)
      .send({ email: 'qa@example.com', password: 'invalid-password' });
    for (let i = 0; i < 5; i++) await attempt().expect(200);
    const blocked = await attempt().expect(429);
    assert.equal(blocked.body.error, 'Demasiados intentos de inicio de sesión');
    assert.equal(login.callCount, 5);
    const recover = () => request(app).post('/api/v1/auth/forgot-password').set('X-Forwarded-For', PROBE_IP)
      .send({ email: 'qa@example.com' });
    for (let i = 0; i < 5; i++) await recover().expect(200);
    await recover().expect(429);
    assert.equal(forgot.callCount, 5);
  });

  it('T-7: MuniERP IA sigue latente: rutas municipales 404 y sujetas al límite global', async () => {
    const app = appWith();
    await probe(app, '/api/municipal/v1/me/memberships').expect(404);
    await probe(app, '/api/municipal/v1/health').expect(404);
    await probe(app, '/api/municipal/v1/me/memberships').expect(429);
  });
});
