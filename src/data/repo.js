import { resumoSessao } from '../domain/caixa.js';
import { avaliar, motivoParaApi, RESULTADOS, vaiParaApi } from '../domain/baixa.js';

/*
 * Banco local do aparelho. Recebe um `db` com a API assíncrona do expo-sqlite
 * (execAsync, runAsync, getFirstAsync, getAllAsync, withExclusiveTransactionAsync).
 * Toda operação que precisa ir para a API entra na `fila`, na mesma transação.
 */

export const ESQUEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS kv (chave TEXT PRIMARY KEY NOT NULL, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessoes (
  id TEXT PRIMARY KEY NOT NULL, operador_id TEXT NOT NULL, abertura_centavos INTEGER NOT NULL,
  aberta_em TEXT NOT NULL, fechada_em TEXT, informado_centavos INTEGER);
CREATE TABLE IF NOT EXISTS movimentos (
  id TEXT PRIMARY KEY NOT NULL, sessao_id TEXT NOT NULL, tipo TEXT NOT NULL, valor_centavos INTEGER NOT NULL,
  observacao TEXT, operador_id TEXT NOT NULL, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS vendas (
  id TEXT PRIMARY KEY NOT NULL, sessao_id TEXT NOT NULL, numero_local INTEGER NOT NULL, total_centavos INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativa', criada_em TEXT NOT NULL, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fichas (
  id TEXT PRIMARY KEY NOT NULL, venda_id TEXT NOT NULL, codigo TEXT NOT NULL UNIQUE, dados TEXT NOT NULL,
  impressoes INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sequencias (prefixo TEXT PRIMARY KEY NOT NULL, ultimo INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS fila (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT NOT NULL, ref TEXT NOT NULL, payload TEXT NOT NULL,
  erro TEXT, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS baixas_remotas (codigo TEXT PRIMARY KEY NOT NULL, baixada_em TEXT);
CREATE TABLE IF NOT EXISTS canceladas_remotas (codigo TEXT PRIMARY KEY NOT NULL);
CREATE TABLE IF NOT EXISTS baixas (
  id TEXT PRIMARY KEY NOT NULL, codigo TEXT, resultado TEXT NOT NULL, motivo TEXT, dados TEXT NOT NULL,
  operador_id TEXT NOT NULL, criada_em TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS baixas_codigo ON baixas (codigo);
`;

/**
 * Transação exclusiva: só as consultas feitas com o `db` recebido entram nela (a sincronização rodando
 * ao mesmo tempo não se mistura com uma venda sendo gravada).
 */
export const transacao = (db, fn) => db.withExclusiveTransactionAsync((txn) => fn(txn));

const TABELAS = ['kv', 'sessoes', 'movimentos', 'vendas', 'fichas', 'sequencias', 'fila', 'baixas_remotas', 'canceladas_remotas', 'baixas'];

export async function migrar(db) {
  await db.execAsync(ESQUEMA);
  // aparelhos instalados antes do modo Balcão: a baixa recebida dos outros passa a guardar onde foi feita
  const colunas = await db.getAllAsync('PRAGMA table_info(baixas_remotas)');
  if (!colunas.some((c) => c.name === 'onde')) await db.execAsync('ALTER TABLE baixas_remotas ADD COLUMN onde TEXT');
}

/** Apaga tudo (novo pareamento). */
export async function resetar(db) {
  await transacao(db, async (db) => {
    for (const t of TABELAS) await db.runAsync(`DELETE FROM ${t}`);
  });
}

// ---- chave/valor (JSON)

export async function ler(db, chave, padrao = null) {
  const row = await db.getFirstAsync('SELECT valor FROM kv WHERE chave = ?', chave);
  return row ? JSON.parse(row.valor) : padrao;
}

export const gravar = (db, chave, valor) =>
  db.runAsync('INSERT INTO kv (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor', chave, JSON.stringify(valor));

const enfileirar = (db, tipo, ref, payload, agora) =>
  db.runAsync('INSERT INTO fila (tipo, ref, payload, criado_em) VALUES (?, ?, ?, ?)', tipo, ref, JSON.stringify(payload), agora);

// ---- catálogo e sequências

/** Guarda o catálogo e garante que as sequências locais nunca fiquem atrás do que a API já recebeu. */
export async function salvarCatalogo(db, catalogo) {
  await transacao(db, async (db) => {
    await gravar(db, 'catalogo', catalogo);
    for (const [prefixo, ultimo] of Object.entries(catalogo.ultimos.fichas)) {
      await db.runAsync(
        'INSERT INTO sequencias (prefixo, ultimo) VALUES (?, ?) ON CONFLICT (prefixo) DO UPDATE SET ultimo = max(ultimo, excluded.ultimo)',
        prefixo, ultimo,
      );
    }
    const local = await ler(db, 'venda_numero', 0);
    await gravar(db, 'venda_numero', Math.max(local, catalogo.ultimos.venda_numero));
  });
}

export async function sequencias(db) {
  const rows = await db.getAllAsync('SELECT prefixo, ultimo FROM sequencias');
  return Object.fromEntries(rows.map((r) => [r.prefixo, r.ultimo]));
}

// ---- sessão de caixa

export const sessaoAberta = (db) => db.getFirstAsync('SELECT * FROM sessoes WHERE fechada_em IS NULL ORDER BY aberta_em DESC');

export async function abrirSessao(db, sessao) {
  if (await sessaoAberta(db)) throw new Error('Já existe um caixa aberto');
  await transacao(db, async (db) => {
    await db.runAsync(
      'INSERT INTO sessoes (id, operador_id, abertura_centavos, aberta_em) VALUES (?, ?, ?, ?)',
      sessao.id, sessao.operador_id, sessao.abertura_centavos, sessao.aberta_em,
    );
    await enfileirar(db, 'sessoes', sessao.id, sessao, sessao.aberta_em);
  });
  return sessao;
}

export async function fecharSessao(db, id, informadoCentavos, agora) {
  let sessao;
  await transacao(db, async (db) => {
    await db.runAsync('UPDATE sessoes SET fechada_em = ?, informado_centavos = ? WHERE id = ? AND fechada_em IS NULL', agora, informadoCentavos, id);
    sessao = await db.getFirstAsync('SELECT * FROM sessoes WHERE id = ?', id);
    await enfileirar(db, 'sessoes', id, sessao, agora);
  });
  return sessao;
}

export async function registrarMovimento(db, mov) {
  await transacao(db, async (db) => {
    await db.runAsync(
      'INSERT INTO movimentos (id, sessao_id, tipo, valor_centavos, observacao, operador_id, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
      mov.id, mov.sessao_id, mov.tipo, mov.valor_centavos, mov.observacao ?? null, mov.operador_id, mov.criado_em,
    );
    await enfileirar(db, 'movimentos', mov.id, mov, mov.criado_em);
  });
}

export async function resumoDaSessao(db, sessao) {
  const vendas = await db.getAllAsync('SELECT status, payload FROM vendas WHERE sessao_id = ?', sessao.id);
  const movimentos = await db.getAllAsync('SELECT tipo, valor_centavos FROM movimentos WHERE sessao_id = ?', sessao.id);
  return resumoSessao({
    aberturaCentavos: sessao.abertura_centavos,
    vendas: vendas.map((v) => ({ ...JSON.parse(v.payload), status: v.status })),
    movimentos,
  });
}

// ---- vendas

/**
 * Grava a venda numa transação: lê as sequências, chama `montar({ sequencias, numeroLocal })`
 * (que devolve { venda, fichas, sequencias }), grava venda, fichas, sequências e põe na fila.
 */
export async function registrarVenda(db, montar) {
  let resultado;
  await transacao(db, async (db) => {
    const numeroLocal = (await ler(db, 'venda_numero', 0)) + 1;
    resultado = montar({ sequencias: await sequencias(db), numeroLocal });
    const { venda, fichas } = resultado;
    await db.runAsync(
      'INSERT INTO vendas (id, sessao_id, numero_local, total_centavos, criada_em, payload) VALUES (?, ?, ?, ?, ?, ?)',
      venda.id, venda.sessao_id, venda.numero_local, venda.total_centavos, venda.criada_em, JSON.stringify(venda),
    );
    for (const f of fichas) {
      await db.runAsync('INSERT INTO fichas (id, venda_id, codigo, dados) VALUES (?, ?, ?, ?)', f.id, venda.id, f.codigo, JSON.stringify(f));
    }
    for (const [prefixo, ultimo] of Object.entries(resultado.sequencias)) {
      await db.runAsync('INSERT INTO sequencias (prefixo, ultimo) VALUES (?, ?) ON CONFLICT (prefixo) DO UPDATE SET ultimo = excluded.ultimo', prefixo, ultimo);
    }
    await gravar(db, 'venda_numero', numeroLocal);
    await enfileirar(db, 'vendas', venda.id, venda, venda.criada_em);
  });
  return resultado;
}

/** Quantas fichas este aparelho já emitiu no evento (o banco local é zerado a cada pareamento). */
export async function contarFichas(db) {
  const r = await db.getFirstAsync('SELECT count(*) AS n FROM fichas');
  return r.n;
}

export async function marcarImpressas(db, fichaIds) {
  for (const id of fichaIds) await db.runAsync('UPDATE fichas SET impressoes = max(impressoes, 1) WHERE id = ?', id);
}

/** Últimas vendas da sessão, com as fichas e o que já se sabe delas (baixada em algum balcão). */
export async function listarVendas(db, sessaoId, limite = 50) {
  const vendas = await db.getAllAsync(
    'SELECT id, numero_local, total_centavos, status, criada_em, payload FROM vendas WHERE sessao_id = ? ORDER BY numero_local DESC LIMIT ?',
    sessaoId, limite,
  );
  const out = [];
  for (const v of vendas) {
    const fichas = await db.getAllAsync(
      `SELECT f.id, f.codigo, f.dados, f.impressoes, b.codigo IS NOT NULL AS baixada
         FROM fichas f LEFT JOIN baixas_remotas b ON b.codigo = f.codigo WHERE f.venda_id = ? ORDER BY f.codigo`,
      v.id,
    );
    const { payload, ...resto } = v;
    out.push({
      ...resto,
      nome_cliente: JSON.parse(payload).nome_cliente,
      fichas: fichas.map((f) => ({ ...JSON.parse(f.dados), impressoes: f.impressoes, baixada: Boolean(f.baixada) })),
    });
  }
  return out;
}

export async function cancelarVenda(db, vendaId, { supervisorId, motivo, agora }) {
  await transacao(db, async (db) => {
    const v = await db.getFirstAsync('SELECT status FROM vendas WHERE id = ?', vendaId);
    if (!v) throw new Error('Venda não encontrada');
    if (v.status === 'cancelada') throw new Error('Venda já cancelada');
    const baixada = await db.getFirstAsync(
      'SELECT f.codigo FROM fichas f JOIN baixas_remotas b ON b.codigo = f.codigo WHERE f.venda_id = ?',
      vendaId,
    );
    if (baixada) throw new Error(`A ficha ${baixada.codigo} já foi retirada no balcão`);
    await db.runAsync("UPDATE vendas SET status = 'cancelada' WHERE id = ?", vendaId);
    await enfileirar(db, 'cancelamentos', vendaId, { venda_id: vendaId, cancelada_por: supervisorId, cancelada_em: agora, motivo }, agora);
  });
}

export async function registrarReimpressao(db, { id, fichaId, operadorId, agora }) {
  await transacao(db, async (db) => {
    await db.runAsync('UPDATE fichas SET impressoes = impressoes + 1 WHERE id = ?', fichaId);
    await enfileirar(db, 'reimpressoes', id, { id, ficha_id: fichaId, operador_id: operadorId, criada_em: agora }, agora);
  });
}

// ---- fila de sincronização

export const pendentes = (db, limite = 200) =>
  db.getAllAsync('SELECT seq, tipo, ref, payload FROM fila WHERE erro IS NULL ORDER BY seq LIMIT ?', limite);

export async function removerDaFila(db, seqs) {
  for (const s of seqs) await db.runAsync('DELETE FROM fila WHERE seq = ?', s);
}

export const marcarErro = (db, seq, erro) => db.runAsync('UPDATE fila SET erro = ? WHERE seq = ?', erro, seq);

export const limparErros = (db) => db.runAsync('UPDATE fila SET erro = NULL WHERE erro IS NOT NULL');

export const listarErros = (db) => db.getAllAsync('SELECT seq, tipo, ref, erro, criado_em FROM fila WHERE erro IS NOT NULL ORDER BY seq');

export async function contarFila(db) {
  const r = await db.getFirstAsync(
    'SELECT count(*) FILTER (WHERE erro IS NULL) AS pendentes, count(*) FILTER (WHERE erro IS NOT NULL) AS erros FROM fila',
  );
  return { pendentes: r.pendentes, erros: r.erros };
}

/** Aplica o feed do /app/sync/pull (baixas e cancelamentos feitos em outros aparelhos). */
export async function aplicarFeed(db, eventos, cursor) {
  await transacao(db, async (db) => {
    for (const e of eventos) {
      if (e.tipo === 'baixa') {
        const onde = e.dados.aparelho_nome ?? (e.dados.aparelho_numero ? `aparelho ${e.dados.aparelho_numero}` : null);
        await db.runAsync('INSERT OR IGNORE INTO baixas_remotas (codigo, baixada_em, onde) VALUES (?, ?, ?)', e.dados.codigo, e.dados.baixada_em, onde);
      } else if (e.tipo === 'cancelamento') {
        for (const codigo of e.dados.codigos) await db.runAsync('INSERT OR IGNORE INTO canceladas_remotas (codigo) VALUES (?)', codigo);
      }
    }
    await gravar(db, 'cursor', cursor);
  });
}

// ---- balcão

/** O que já se sabe da ficha: baixa anterior (deste balcão ou de outro aparelho) e se a venda foi cancelada. */
async function situacaoDaFicha(db, codigo) {
  const minha = await db.getFirstAsync(
    "SELECT criada_em FROM baixas WHERE codigo = ? AND resultado = 'valida' ORDER BY criada_em LIMIT 1", codigo,
  );
  const remota = minha ? null : await db.getFirstAsync('SELECT baixada_em, onde FROM baixas_remotas WHERE codigo = ?', codigo);
  const anterior = minha ? { baixada_em: minha.criada_em, onde: 'neste balcão' } : remota && { baixada_em: remota.baixada_em, onde: remota.onde };
  const cancelada = Boolean(await db.getFirstAsync('SELECT codigo FROM canceladas_remotas WHERE codigo = ?', codigo));
  return { anterior, cancelada };
}

/**
 * Avalia a ficha lida e grava o resultado numa transação (duas leituras seguidas da mesma ficha não
 * passam as duas). Entregues e recusadas com código vão para a fila da API.
 */
export async function processarLeitura(db, { lido, catalogo, operadorId, id, agora }) {
  let r;
  await transacao(db, async (db) => {
    const situacao = lido.codigo ? await situacaoDaFicha(db, lido.codigo) : {};
    r = { ...avaliar({ lido, catalogo, ...situacao }), id, em: agora };
    await db.runAsync(
      'INSERT INTO baixas (id, codigo, resultado, motivo, dados, operador_id, criada_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id, r.codigo, r.resultado, r.motivo, JSON.stringify(r), operadorId, agora,
    );
    if (vaiParaApi(r)) {
      const valida = r.resultado === RESULTADOS.valida;
      await enfileirar(db, 'baixas', id, {
        id, codigo: r.codigo, operador_id: operadorId, baixada_em: agora, valida, motivo_recusa: valida ? null : motivoParaApi(r),
      }, agora);
    }
  });
  return r;
}

/** Últimas leituras deste balcão (entregues e recusadas), da mais nova para a mais antiga. */
export async function listarBaixas(db, limite = 100) {
  const rows = await db.getAllAsync('SELECT dados FROM baixas ORDER BY criada_em DESC, rowid DESC LIMIT ?', limite);
  return rows.map((r) => JSON.parse(r.dados));
}

export async function contarBaixas(db) {
  const r = await db.getFirstAsync(
    "SELECT count(*) FILTER (WHERE resultado = 'valida') AS entregues, count(*) FILTER (WHERE resultado <> 'valida') AS recusadas FROM baixas",
  );
  return { entregues: r.entregues, recusadas: r.recusadas };
}
