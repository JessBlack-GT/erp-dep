'use strict';
/**
 * RC-32 — regresión local (sin Atlas) de la subida interrumpida en GridFS.
 * Causa del fallo en MongoDB real (B-1 lote 4, ejecución 20261202164222): GridFSBucketWriteStream.abort() ejecuta
 * chunks.deleteMany → acción `remove`, que munierp_qa_setup no tiene (y no debe tener). La prueba corregida simula la
 * caída sin abort() y conserva todas las comprobaciones. Aquí se ejecuta el `run` REAL de RC-32 contra un doble de
 * GridFS con la semántica del controlador y el almacenamiento productivo (createGridFsStorage).
 */
const assert = require('assert');
const { CASES } = require('./repository-contract/cases');
const { decideCase } = require('./repository-contract/define');
const { contractSeed } = require('./repository-contract/seed');
const { createMemoryStore } = require('../../src/modules/municipal/mocks/in-memory-store');
const { createGridFsStorage } = require('../../src/modules/municipal/persistence/mongo/gridfs-storage');
const { createFakeGridFs } = require('./support/fake-gridfs');

const RC32 = CASES.find((c) => c.id === 'RC-32');
// Acciones del rol munierp_qa_setup sobre munierp_qa (sin `remove` ni acciones destructivas).
const SETUP = new Set(['find', 'insert', 'update', 'listCollections', 'listIndexes', 'createCollection', 'createIndex']);

function env(options = {}) {
  const gridfs = createFakeGridFs({ bucketName: 'municipal_ctest_1_files', permissions: SETUP, ...options });
  const store = options.store || createMemoryStore(contractSeed());
  const storage = options.storage || createGridFsStorage({ bucket: gridfs.bucket });
  return { gridfs, ctx: { store, storage, mongo: { db: gridfs.db, bucket: gridfs.bucket, names: gridfs.names } } };
}

describe('RC-32 — subida interrumpida en GridFS sin `remove`', () => {
  it('reproduce la causa: abort() exige `remove` y falla con munierp_qa_setup como en Atlas', async () => {
    const { gridfs } = env();
    const upload = gridfs.bucket.openUploadStream('a'.repeat(32), { chunkSizeBytes: 4 });
    await new Promise((resolve, reject) => upload.write(Buffer.from('%PDF'), (e) => (e ? reject(e) : resolve())));
    await assert.rejects(upload.abort(), /user is not allowed to do action \[remove\] on \[munierp_qa\.municipal_ctest_1_files\.chunks\]/);
  });

  it('la prueba corregida aprueba con munierp_qa_setup, sin abort() ni `remove`', async () => {
    const { gridfs, ctx } = env();
    await RC32.run(ctx);
    assert.ok(!gridfs.calls.some((c) => c.startsWith('remove ')), 'ninguna operación de borrado');
    // Residuo esperado: el fragmento huérfano de la subida interrumpida, el binario válido y el duplicado rechazado.
    assert.strictEqual(gridfs.files.size, 1, 'un único archivo completo');
    assert.ok(gridfs.chunks.length >= 2, 'fragmento huérfano conservado más el binario válido');
  });

  it('el corte es determinista: el fragmento existe antes de comprobar y no hay documento de archivo', async () => {
    const { gridfs } = env();
    const upload = gridfs.bucket.openUploadStream('b'.repeat(32), { chunkSizeBytes: 4 });
    await new Promise((resolve, reject) => upload.write(Buffer.from('%PDF'), (e) => (e ? reject(e) : resolve())));
    assert.strictEqual(await gridfs.db.collection('municipal_ctest_1_files.chunks').countDocuments({ files_id: upload.id }), 1);
    assert.strictEqual(await gridfs.db.collection('municipal_ctest_1_files.files').countDocuments({ filename: 'b'.repeat(32) }), 0);
  });

  describe('no es un PASS artificial: falla si se rompe cualquiera de sus garantías', () => {
    it('si la subida interrumpida dejara un archivo completo', async () => {
      const { ctx } = env({ filesOnFirstWrite: true });
      await assert.rejects(RC32.run(ctx), /sin documento de archivo/);
    });

    it('si no se rechazaran claves de archivo duplicadas', async () => {
      const { ctx } = env({ uniqueFilename: false });
      await assert.rejects(RC32.run(ctx), /rechaza el duplicado/);
    });

    it('si el documento dejara de aparecer como PENDIENTE conciliable', async () => {
      const store = createMemoryStore(contractSeed());
      const broken = Object.create(store);
      broken.pendingDocuments = async () => [];
      const { ctx } = env({ store: broken });
      await assert.rejects(RC32.run(ctx), /conciliable/);
    });

    it('si el binario leído no coincidiera con su SHA-256', async () => {
      const base = env();
      const storage = createGridFsStorage({ bucket: base.gridfs.bucket });
      const tampered = { put: storage.put, get: async (key) => Buffer.concat([await storage.get(key), Buffer.from('x')]) };
      const { ctx } = env({ storage: tampered });
      ctx.mongo = base.ctx.mongo;
      await assert.rejects(RC32.run(ctx), (e) => e.code === 'ERR_ASSERTION');
    });

    it('si quedara binario utilizable tras el corte', async () => {
      const base = env();
      const storage = createGridFsStorage({ bucket: base.gridfs.bucket });
      const leaky = { put: storage.put, get: async () => Buffer.from('%PDF') };
      const { ctx } = env({ storage: leaky });
      ctx.mongo = base.ctx.mongo;
      await assert.rejects(RC32.run(ctx), /sin binario utilizable/);
    });
  });

  it('sigue siendo L3: pendiente fuera de MongoDB real y ejecutado con kind mongo', () => {
    assert.strictEqual(decideCase(RC32, 'memory'), 'pending');
    assert.strictEqual(decideCase(RC32, 'mongo-double'), 'pending');
    assert.strictEqual(decideCase(RC32, 'mongo', {}), 'run');
  });
});
