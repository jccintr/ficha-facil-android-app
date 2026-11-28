import * as repo from '../data/repo.js';

const TIPOS = ['sessoes', 'movimentos', 'vendas', 'cancelamentos', 'reimpressoes', 'baixas'];

/**
 * Envia a fila para a API em lotes e aplica o que vier de volta.
 * Devolve quantos registros foram aceitos e recusados.
 */
export async function enviar(db, api, { lote = 200 } = {}) {
  let aceitos = 0;
  let recusados = 0;
  for (;;) {
    const fila = await repo.pendentes(db, lote);
    if (!fila.length) break;
    const corpo = Object.fromEntries(TIPOS.map((t) => [t, []]));
    for (const f of fila) corpo[f.tipo].push(JSON.parse(f.payload));
    const res = await api.push(corpo);
    const ok = new Set(Object.entries(res.aceitos).flatMap(([tipo, refs]) => refs.map((ref) => `${tipo}:${ref}`)));
    const erros = new Map(res.rejeitados.map((r) => [`${r.tipo}:${r.id}`, r.erro]));
    const remover = [];
    for (const f of fila) {
      const chave = `${f.tipo}:${f.ref}`;
      if (ok.has(chave)) remover.push(f.seq);
      else await repo.marcarErro(db, f.seq, erros.get(chave) ?? 'Não confirmado pelo servidor');
    }
    await repo.removerDaFila(db, remover);
    aceitos += remover.length;
    recusados += fila.length - remover.length;
  }
  return { aceitos, recusados };
}

/** Busca no servidor o que outros aparelhos fizeram (baixas, cancelamentos) e o estado do evento. */
export async function receber(db, api) {
  let cursor = await repo.ler(db, 'cursor', 0);
  let recebidos = 0;
  let ultimo;
  do {
    ultimo = await api.pull(cursor);
    await repo.aplicarFeed(db, ultimo.eventos, ultimo.cursor);
    recebidos += ultimo.eventos.length;
    cursor = ultimo.cursor;
  } while (ultimo.mais);
  return { recebidos, catalogoVersao: ultimo.catalogo_versao, eventoStatus: ultimo.evento_status };
}

/** Baixa o catálogo se a versão mudou (ou se não há nenhum). Devolve o catálogo atual. */
export async function atualizarCatalogo(db, api, versaoServidor) {
  const atual = await repo.ler(db, 'catalogo');
  if (atual && versaoServidor !== undefined && atual.evento.catalogo_versao === versaoServidor) return atual;
  const novo = await api.catalogo();
  await repo.salvarCatalogo(db, novo);
  return novo;
}

/** Ciclo completo: envia, recebe e atualiza o catálogo. */
export async function sincronizar(db, api) {
  const envio = await enviar(db, api);
  const recebimento = await receber(db, api);
  const catalogo = await atualizarCatalogo(db, api, recebimento.catalogoVersao);
  return { ...envio, recebidos: recebimento.recebidos, eventoStatus: recebimento.eventoStatus, catalogo, em: new Date().toISOString() };
}
