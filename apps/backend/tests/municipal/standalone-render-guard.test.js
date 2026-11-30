'use strict';
const assert = require('node:assert/strict');
const { readRenderQaConfig } = require('../../scripts/municipal-render-config.cjs');
const hex = (char) => char.repeat(32);
function env(overrides = {}) {
  return {
    RENDER: 'true', NODE_ENV: 'test', PORT: '10000', MUNICIPAL_QA_RENDER_ENABLED: '1',
    RENDER_GIT_BRANCH: 'feature/munierp-standalone', MUNICIPAL_QA_DEPLOYMENT: 'standalone',
    RENDER_EXTERNAL_URL: 'https://munierp-ia-standalone-qa.onrender.com',
    MUNICIPAL_QA_USERS_JSON: JSON.stringify({ ventanilla: hex('a'), obras: hex('b'), auditor: hex('c') }),
    ...overrides,
  };
}
describe('MuniERP IA standalone: guardia de Render sin Atlas', () => {
  it('acepta solamente la combinación de nuevo servicio y rama exclusiva', () => {
    const conf = readRenderQaConfig(env());
    assert.equal(conf.deployment, 'standalone');
    assert.equal(conf.origin, env().RENDER_EXTERNAL_URL);
    assert.equal(conf.matchesPassword('obras', hex('b')), true);
    assert.equal(conf.matchesPassword('obras', hex('a')), false);
    assert.ok(!JSON.stringify(conf).includes(hex('b')));
    assert.equal(readRenderQaConfig(env({ RENDER_EXTERNAL_URL: 'https://munierp-ia-standalone-qa-4abc.onrender.com' })).deployment, 'standalone');
  });
  it('mantiene operativo el Render legado sin cambiar su marcador', () => {
    const legacy = env({ MUNICIPAL_QA_DEPLOYMENT: undefined,
      RENDER_GIT_BRANCH: 'integration/munierp-atlas-qa',
      RENDER_EXTERNAL_URL: 'https://yj-nexo-munierp-qa.onrender.com' });
    assert.equal(readRenderQaConfig(legacy).deployment, 'legacy');
  });
  it('rechaza producción, main, PR, ramas cruzadas y host del servicio existente', () => {
    for (const mutation of [
      { NODE_ENV: 'production' }, { RENDER: 'false' },
      { RENDER_GIT_BRANCH: 'main' }, { RENDER_GIT_BRANCH: 'integration/munierp-atlas-qa' },
      { IS_PULL_REQUEST: 'true' }, { MUNICIPAL_QA_DEPLOYMENT: 'production' },
      { MUNICIPAL_QA_DEPLOYMENT: undefined },
      { RENDER_EXTERNAL_URL: 'https://yj-nexo-munierp-qa.onrender.com' },
      { RENDER_EXTERNAL_URL: 'https://yj-nexo-api.onrender.com' },
      { RENDER_EXTERNAL_URL: 'http://munierp-ia-standalone-qa.onrender.com' },
      { MUNICIPAL_QA_RENDER_ENABLED: '0' },
    ]) assert.throws(() => readRenderQaConfig(env(mutation)));
  });
});
