'use strict';
/**
 * Registra la suite de contrato para una implementación del puerto.
 *
 * @param {{ label: string, kind: 'memory'|'mongo-double'|'mongo', createEnv: () => Promise<{ store: any, storage: any, mongo?: any, close?: Function }> }} impl
 *
 * - L1 se ejecuta siempre.
 * - L2 se ejecuta; fuera de `mongo` (memoria o doble del controlador) es una aproximación sin valor de
 *   certificación y el título lo indica.
 * - L3 se ejecuta solo con `kind: 'mongo'` (MongoDB real autorizado) y si el caso tiene `run`; en los
 *   demás casos queda PENDIENTE (mocha lo cuenta como pending).
 */
const { CASES, LEVEL_LABEL } = require('./cases');
const { withFaults } = require('./faults');
const { assertRepositoryPort } = require('../../../src/modules/municipal/persistence/repository-port');

/**
 * Decisión explícita por caso: 'run' o 'pending'. Sin MongoDB real autorizado (`kind !== 'mongo'`),
 * todo L3 queda PENDIENTE: nunca se aprueba por ausencia de la base.
 * Un L3 con `requires` (p. ej. RC-33: MUNICIPAL_QA_APP_URI) también queda PENDIENTE si falta su condición.
 * @param {{ level: string, run?: Function, requires?: { env: string, check: Function } }} c @param {string} kind
 * @param {Record<string, string|undefined>} [env]
 */
function decideCase(c, kind, env = process.env) {
  if (c.level !== 'L3') return 'run';
  if (kind !== 'mongo' || typeof c.run !== 'function') return 'pending';
  return c.requires && !c.requires.check(env) ? 'pending' : 'run';
}

function defineRepositoryContract(impl) {
  describe(`Contrato del repositorio municipal — ${impl.label}`, () => {
    const areas = [...new Set(CASES.map((c) => c.area))];
    for (const area of areas) {
      describe(area, () => {
        for (const c of CASES.filter((x) => x.area === area)) {
          const label = c.level === 'L2' && impl.kind === 'mongo' ? 'L2 concurrencia en MongoDB real' : LEVEL_LABEL[c.level];
          const title = `${c.id} [${label}] ${c.title}`;
          if (decideCase(c, impl.kind) === 'pending') {
            const missing = impl.kind === 'mongo' && c.requires ? ` (falta ${c.requires.env})` : '';
            it(`${title} — pendiente${missing}: ${c.verify}`);
            continue;
          }
          it(title, async () => {
            const env = await impl.createEnv();
            try {
              assertRepositoryPort(env.store);
              const faults = withFaults(env.store);
              await c.run({ store: env.store, storage: env.storage, faults, mongo: env.mongo });
            } finally {
              if (env.close) await env.close();
            }
          });
        }
      });
    }
  });
}

module.exports = { defineRepositoryContract, decideCase };
