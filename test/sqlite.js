// Adaptador de sql.js (SQLite em WebAssembly, sem compilação nativa) com a mesma API assíncrona do expo-sqlite,
// para testar o repo com SQLite de verdade.
const initSqlJs = require('sql.js');

let SQL;

async function abrirBanco() {
  SQL ??= await initSqlJs();
  const raw = new SQL.Database();
  const args = (a) => (a.length === 1 && Array.isArray(a[0]) ? a[0] : a).map((v) => (typeof v === 'boolean' ? Number(v) : v ?? null));
  const todas = (sql, params) => {
    const st = raw.prepare(sql);
    try {
      st.bind(params);
      const rows = [];
      while (st.step()) rows.push(st.getAsObject());
      return rows;
    } finally {
      st.free();
    }
  };
  let fila = Promise.resolve();
  const db = {
    execAsync: async (sql) => { raw.exec(sql); },
    runAsync: async (sql, ...a) => {
      raw.run(sql, args(a));
      return { changes: raw.getRowsModified() };
    },
    getFirstAsync: async (sql, ...a) => todas(sql, args(a))[0] ?? null,
    getAllAsync: async (sql, ...a) => todas(sql, args(a)),
    withExclusiveTransactionAsync(fn) {
      const run = fila.then(async () => {
        raw.exec('BEGIN');
        try {
          await fn(db);
          raw.exec('COMMIT');
        } catch (err) {
          raw.exec('ROLLBACK');
          throw err;
        }
      });
      fila = run.catch(() => {});
      return run;
    },
  };
  return db;
}

module.exports = { abrirBanco };
