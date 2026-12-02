'use strict';
/* MT-60, MT-61 y congelamiento de la matriz municipal (RQ05). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const rbac = require('../../src/security/rbac');
const perms = require('../../src/modules/municipal/policy/permissions');

const SRC = path.resolve(__dirname, '../../src');
const MODULE = path.join(SRC, 'modules', 'municipal');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : [],
  );
}
const requiresOf = (file) => [...fs.readFileSync(file, 'utf8').matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);

describe('MuniERP — catálogo ERP intacto (MT-60)', () => {
  it('el catálogo del ERP conserva sus 30 permisos de main@d5b64b0, ninguno municipal', () => {
    assert.strictEqual(rbac.PERMISSIONS.length, 30);
    assert.ok(rbac.PERMISSIONS.every((p) => !p.startsWith('municipal.')));
    const digest = crypto.createHash('sha256').update(rbac.PERMISSIONS.join('\n')).digest('hex');
    assert.strictEqual(digest, crypto.createHash('sha256').update([
      'commercial.read', 'commercial.create', 'commercial.update', 'commercial.confirm', 'commercial.cancel',
      'customers.read', 'customers.create', 'customers.update', 'customers.delete',
      'suppliers.read', 'suppliers.create', 'suppliers.update', 'suppliers.delete',
      'products.read', 'products.create', 'products.update', 'products.delete',
      'inventory.read', 'inventory.entry', 'inventory.exit', 'inventory.transfer', 'inventory.adjust', 'inventory.warehouse.manage',
      'users.read', 'users.create', 'users.update', 'users.status', 'users.assignRole', 'roles.read', 'roles.manage',
    ].join('\n')).digest('hex'));
  });

  it('ningún rol del ERP (incluidos admin y superadmin) contiene permisos municipales', () => {
    for (const [role, list] of Object.entries(rbac.ROLE_PERMISSIONS))
      assert.ok(list.every((p) => !p.startsWith('municipal.')), role);
    assert.ok(!rbac.hasPermission({ isSuperadmin: true, permissions: [] }, 'municipal.requests.read'));
  });
});

describe('MuniERP — matriz municipal congelada (04-ROLES-PERMISOS)', () => {
  it('21 permisos y 7 roles registrados', () => {
    assert.strictEqual(perms.PERMISSIONS.length, 21);
    assert.deepStrictEqual([...perms.ROLES], ['ADMIN_MUNICIPAL', 'SUPERVISOR_MUNICIPAL', 'TITULAR_DEPENDENCIA', 'OPERADOR_DEPENDENCIA', 'VENTANILLA', 'AUDITOR_MUNICIPAL', 'CONSULTA']);
  });

  it('separación de funciones: ADMIN_MUNICIPAL no lee expedientes, documentos ni indicadores (MT-11)', () => {
    for (const p of ['municipal.requests.read', 'municipal.documents.read', 'municipal.indicators.read', 'municipal.citizens.read'])
      assert.strictEqual(perms.scopeFor('ADMIN_MUNICIPAL', p), null, p);
  });

  it('auditor solo metadatos y sin escritura (MT-12)', () => {
    assert.strictEqual(perms.scopeFor('AUDITOR_MUNICIPAL', 'municipal.requests.read'), 'META');
    for (const p of perms.PERMISSIONS.filter((x) => /\.(create|update|assign|assignUser|close|cancel|grant|upload|retire|manage)$/.test(x)))
      assert.strictEqual(perms.scopeFor('AUDITOR_MUNICIPAL', p), null, p);
  });

  it('asignación de roles: nadie crea ADMIN_MUNICIPAL por API; solo ADMIN asigna (MT-10)', () => {
    assert.strictEqual(perms.canAssignRole('ADMIN_MUNICIPAL', 'ADMIN_MUNICIPAL'), false);
    assert.strictEqual(perms.canAssignRole('ADMIN_MUNICIPAL', 'TITULAR_DEPENDENCIA'), true);
    assert.strictEqual(perms.canAssignRole('TITULAR_DEPENDENCIA', 'OPERADOR_DEPENDENCIA'), false);
    assert.strictEqual(perms.canAssignRole('ADMIN_MUNICIPAL', 'NO_EXISTE'), false);
  });

  it('un permiso no registrado se rechaza en lugar de ignorarse', () => {
    assert.throws(() => perms.scopeFor('TITULAR_DEPENDENCIA', 'municipal.todo'), /no registrado/);
  });
});

describe('MuniERP — frontera de módulo (MT-61)', () => {
  it('el módulo municipal solo importa de sí mismo, de Node, —en http/— de express y —solo en el CLI del preflight— de mongoose', () => {
    const builtin = new Set(require('module').builtinModules);
    const HTTP = path.join(MODULE, 'http') + path.sep;
    const IDENTITY = path.join(MODULE, 'http', 'erp-identity.js');
    const PREFLIGHT_CLI = path.join(MODULE, 'persistence', 'mongo', 'preflight-cli.js');
    // Única puerta al núcleo: middlewares centrales de identidad y resolveAccess del ERP (sin modificarlos).
    const CORE_ALLOWED = new Set([path.join(SRC, 'middleware', 'authenticate'), path.join(SRC, 'middleware', 'authorize'), path.join(SRC, 'security', 'rbac')]);
    for (const file of walk(MODULE))
      for (const req of requiresOf(file)) {
        const where = `${path.relative(SRC, file)} importa ${req}`;
        if (req.startsWith('.')) {
          const target = path.resolve(path.dirname(file), req);
          if (target.startsWith(MODULE + path.sep)) continue;
          assert.ok(file === IDENTITY && CORE_ALLOWED.has(target), where);
        } else if (req === 'express') assert.ok(file.startsWith(HTTP), where);
        // F1-05 paso 3: único punto que obtiene el controlador (mongoose.mongo), con carga diferida tras la guardia.
        else if (req === 'mongoose') assert.strictEqual(file, PREFLIGHT_CLI, where);
        else assert.ok(builtin.has(req), where);
      }
  });

  it('el ERP no importa el módulo municipal y no lo monta por defecto', async () => {
    // C-01: la única excepción es server.js → modules/municipal/activation (activación explícita,
    // desactivada por defecto y rechazada en producción). app.js, rutas y el resto del ERP siguen sin importarlo.
    const SERVER = path.join(SRC, 'server.js');
    for (const file of walk(SRC).filter((f) => !f.startsWith(MODULE + path.sep))) {
      const municipal = requiresOf(file).filter((r) => r.includes('municipal'));
      // La apertura MongoDB de QA (preflight, permisos y esquema) se inyecta desde el script ya existente.
      if (file === SERVER) assert.deepStrictEqual(municipal, ['./modules/municipal/activation', '../scripts/municipal-atlas-qa.cjs'], 'server.js');
      else assert.deepStrictEqual(municipal, [], path.relative(SRC, file));
    }
    const res = await require('supertest')(require('../../src/app')).get('/api/municipal/v1/me/memberships').expect(404);
    assert.strictEqual(res.body.error, 'Ruta no encontrada');
  });
});
