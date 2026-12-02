'use strict';
/**
 * Doble de GridFS con la semántica del controlador mongodb 5.9 que afecta a RC-32 (sin red):
 *  - openUploadStream(filename, { chunkSizeBytes }): cada fragmento completo se inserta en `<bucket>.chunks` y el
 *    callback de write() se invoca tras la inserción (asíncrona); sin end() nunca se crea `<bucket>.files`.
 *  - end(): inserta el fragmento restante y después el documento de archivo; el nombre de archivo es ÚNICO
 *    (índice uniq_file_storage_key) → error 11000 en el duplicado.
 *  - abort(): chunks.deleteMany({ files_id }) → exige la acción `remove`; sin ella falla como en Atlas.
 * `permissions` modela las acciones del rol (munierp_qa_setup no tiene `remove`). `calls` registra cada operación.
 */
const { Writable, Readable } = require('stream');

function createFakeGridFs({ dbName = 'munierp_qa', bucketName, permissions, uniqueFilename = true, filesOnFirstWrite = false }) {
  const files = new Map();
  const chunks = [];
  const calls = [];
  let seq = 0;
  const allow = (action, ns) => {
    calls.push(`${action} ${ns}`);
    if (!permissions.has(action)) throw Object.assign(new Error(`user is not allowed to do action [${action}] on [${dbName}.${ns}]`), { code: 13, codeName: 'Unauthorized' });
  };
  const filesNs = `${bucketName}.files`;
  const chunksNs = `${bucketName}.chunks`;
  const insertFile = (doc) => {
    allow('insert', filesNs);
    if (uniqueFilename && [...files.values()].some((f) => f.filename === doc.filename)) {
      throw Object.assign(new Error('E11000 duplicate key error collection: ' + filesNs + ' index: uniq_file_storage_key'), { code: 11000 });
    }
    files.set(String(doc._id), doc);
  };

  class UploadStream extends Writable {
    constructor(filename, options = {}) {
      super();
      this.id = `f${++seq}`;
      this.filename = filename;
      this.size = options.chunkSizeBytes || 255 * 1024;
      this.buffer = Buffer.alloc(0);
      this.n = 0;
      this.length = 0;
      this.metadata = options.metadata;
      this.aborted = false;
    }

    _write(chunk, _enc, cb) {
      if (this.aborted) return cb(new Error('Stream has been aborted'));
      this.buffer = Buffer.concat([this.buffer, Buffer.from(chunk)]);
      this.length += chunk.length;
      const pending = [];
      while (this.buffer.length >= this.size) {
        const data = this.buffer.subarray(0, this.size);
        this.buffer = this.buffer.subarray(this.size);
        const n = this.n++;
        pending.push(new Promise((resolve, reject) => setImmediate(() => {
          try { allow('insert', chunksNs); chunks.push({ files_id: this.id, n, data: Buffer.from(data) }); resolve(); } catch (e) { reject(e); }
        })));
      }
      if (filesOnFirstWrite && !files.has(this.id)) {
        try { insertFile({ _id: this.id, filename: this.filename, length: this.length, metadata: this.metadata }); } catch (e) { return cb(e); }
      }
      return Promise.all(pending).then(() => cb(), cb);
    }

    _final(cb) {
      setImmediate(() => {
        try {
          if (this.buffer.length) { allow('insert', chunksNs); chunks.push({ files_id: this.id, n: this.n++, data: Buffer.from(this.buffer) }); }
          if (!files.has(this.id)) insertFile({ _id: this.id, filename: this.filename, length: this.length, metadata: this.metadata });
          cb();
        } catch (e) { cb(e); }
      });
    }

    async abort() {
      this.aborted = true;
      allow('remove', chunksNs);
      for (let i = chunks.length - 1; i >= 0; i -= 1) if (chunks[i].files_id === this.id) chunks.splice(i, 1);
    }
  }

  const matches = (doc, filter) => Object.entries(filter).every(([k, v]) => doc[k] === v);
  const bucket = {
    openUploadStream: (filename, options) => new UploadStream(filename, options),
    find(filter) {
      let lim = 0;
      const cursor = { limit(n) { lim = n; return cursor; }, async toArray() { allow('find', filesNs); const rows = [...files.values()].filter((f) => matches(f, filter)); return lim ? rows.slice(0, lim) : rows; } };
      return cursor;
    },
    openDownloadStream(id) {
      allow('find', chunksNs);
      const data = Buffer.concat(chunks.filter((c) => c.files_id === String(id)).sort((a, b) => a.n - b.n).map((c) => c.data));
      return Readable.from([data]);
    },
  };
  const db = {
    databaseName: dbName,
    collection(name) {
      return {
        async countDocuments(filter = {}) {
          allow('find', name);
          if (name === filesNs) return [...files.values()].filter((f) => matches(f, filter)).length;
          if (name === chunksNs) return chunks.filter((c) => matches(c, filter)).length;
          return 0;
        },
      };
    },
  };
  return { bucket, db, files, chunks, calls, names: { files: bucketName } };
}

module.exports = { createFakeGridFs };
