import * as SQLite from 'expo-sqlite';
import { migrar } from './repo';

// Uma única conexão por execução do app. Abrir o mesmo arquivo de novo (o AppProvider é montado outra vez
// a cada recarga em desenvolvimento) faz o expo-sqlite fechar a conexão compartilhada quando o objeto
// antigo é descartado, e a próxima consulta falha com NullPointerException em prepareAsync.
let aberto = null;

/** Abre (uma vez) o banco local do aparelho e aplica o esquema. */
export function abrirBanco() {
  aberto ??= (async () => {
    const db = await SQLite.openDatabaseAsync('ficha-facil.db');
    await migrar(db);
    return db;
  })().catch((err) => {
    aberto = null; // deixa tentar de novo na próxima chamada
    throw err;
  });
  return aberto;
}
