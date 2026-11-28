import * as repo from '../src/data/repo';
import * as c from '../src/domain/carrinho';
import { montarVenda } from '../src/domain/venda';
const { abrirBanco } = require('./sqlite');
const { catalogo, mapas, itens, uuid, AGORA } = require('./fixtures');

const refr = itens.find((i) => i.id === 'refr');

async function novoBanco() {
  const db = await abrirBanco();
  await repo.migrar(db);
  return db;
}

const fila = (db) => db.getAllAsync('SELECT tipo, ref, erro FROM fila ORDER BY seq');

async function vender(db, sessaoId, qtd = 2) {
  const carrinho = c.adicionar(c.carrinhoVazio(), refr, qtd);
  return repo.registrarVenda(db, ({ sequencias, numeroLocal }) => montarVenda({
    ...mapas(), carrinho, sequencias, numeroLocal, caixa: 2, sessaoId, operadorId: 'op', uuid, agora: AGORA,
    pagamentos: [{ id: uuid(), forma: 'dinheiro', valor_centavos: 600 * qtd, recebido_centavos: 600 * qtd }],
  }));
}

describe('repo', () => {
  it('kv guarda JSON e devolve o padrão', async () => {
    const db = await novoBanco();
    expect(await repo.ler(db, 'x', 5)).toBe(5);
    expect(await repo.ler(db, 'x')).toBeNull();
    await repo.gravar(db, 'x', { a: 1 });
    await repo.gravar(db, 'x', { a: 2 });
    expect(await repo.ler(db, 'x')).toEqual({ a: 2 });
  });

  it('catálogo nunca faz as sequências andarem para trás', async () => {
    const db = await novoBanco();
    await repo.salvarCatalogo(db, { ...catalogo, ultimos: { fichas: { B: 10, L: 3 }, venda_numero: 4 } });
    expect(await repo.sequencias(db)).toEqual({ B: 10, L: 3 });
    await repo.salvarCatalogo(db, { ...catalogo, ultimos: { fichas: { B: 2, L: 9 }, venda_numero: 1 } });
    expect(await repo.sequencias(db)).toEqual({ B: 10, L: 9 });
    expect(await repo.ler(db, 'venda_numero')).toBe(4);
    expect((await repo.ler(db, 'catalogo')).ultimos.fichas.L).toBe(9);
  });

  it('abre, movimenta, vende, resume e fecha o caixa — tudo na fila', async () => {
    const db = await novoBanco();
    expect(await repo.sessaoAberta(db)).toBeNull();
    const s = { id: 's1', operador_id: 'op', abertura_centavos: 10000, aberta_em: AGORA };
    await repo.abrirSessao(db, s);
    await expect(repo.abrirSessao(db, { ...s, id: 's2' })).rejects.toThrow('Já existe um caixa aberto');
    await repo.registrarMovimento(db, { id: 'm1', sessao_id: 's1', tipo: 'sangria', valor_centavos: 3000, operador_id: 'sup', criado_em: AGORA });
    await repo.registrarMovimento(db, { id: 'm2', sessao_id: 's1', tipo: 'suprimento', valor_centavos: 1000, observacao: 'troco', operador_id: 'sup', criado_em: AGORA });
    const v1 = await vender(db, 's1', 2);
    expect(v1.fichas.map((f) => f.codigo)).toEqual(['B2-001', 'B2-002']);
    const v2 = await vender(db, 's1', 1);
    expect(v2.venda.numero_local).toBe(2);
    expect(v2.fichas[0].codigo).toBe('B2-003');
    expect(await repo.sequencias(db)).toEqual({ B: 3 });
    expect(await repo.contarFichas(db)).toBe(3);
    const r = await repo.resumoDaSessao(db, await repo.sessaoAberta(db));
    expect(r).toMatchObject({ vendas: 2, totalVendido: 1800, sangrias: 3000, suprimentos: 1000, esperadoDinheiro: 10000 + 1800 + 1000 - 3000 });
    const fechada = await repo.fecharSessao(db, 's1', 9800, AGORA);
    expect(fechada).toMatchObject({ id: 's1', informado_centavos: 9800, fechada_em: AGORA });
    expect(await repo.sessaoAberta(db)).toBeNull();
    expect((await fila(db)).map((f) => `${f.tipo}:${f.ref}`)).toEqual([
      'sessoes:s1', 'movimentos:m1', 'movimentos:m2', `vendas:${v1.venda.id}`, `vendas:${v2.venda.id}`, 'sessoes:s1',
    ]);
    const payload = JSON.parse((await db.getFirstAsync("SELECT payload FROM fila WHERE tipo = 'movimentos' AND ref = 'm1'")).payload);
    expect(payload).toMatchObject({ tipo: 'sangria' });
    expect(payload).not.toHaveProperty('observacao');
  });

  it('venda que falha ao montar não grava nada', async () => {
    const db = await novoBanco();
    await expect(repo.registrarVenda(db, () => { throw new Error('Pagamento incompleto'); })).rejects.toThrow('Pagamento incompleto');
    expect(await repo.ler(db, 'venda_numero')).toBeNull();
    expect(await fila(db)).toEqual([]);
  });

  it('lista vendas com fichas, marca impressas, reimprime e cancela', async () => {
    const db = await novoBanco();
    await repo.abrirSessao(db, { id: 's1', operador_id: 'op', abertura_centavos: 0, aberta_em: AGORA });
    const v1 = await vender(db, 's1', 2);
    const v2 = await vender(db, 's1', 1);
    await repo.marcarImpressas(db, v1.fichas.map((f) => f.id));
    await repo.registrarReimpressao(db, { id: 'r1', fichaId: v1.fichas[0].id, operadorId: 'sup', agora: AGORA });
    let lista = await repo.listarVendas(db, 's1');
    expect(lista.map((v) => v.numero_local)).toEqual([2, 1]);
    expect(lista[1]).toMatchObject({ status: 'ativa', total_centavos: 1200, nome_cliente: null });
    expect(lista[1].fichas.map((f) => [f.codigo, f.impressoes, f.baixada])).toEqual([['B2-001', 2, false], ['B2-002', 1, false]]);
    expect(lista[1].fichas[0].impressao.itens).toEqual([{ nome: 'REFRIGERANTE', codigo: 'REFR', quantidade: 1 }]);

    await repo.aplicarFeed(db, [{ tipo: 'baixa', dados: { codigo: 'B2-002', baixada_em: AGORA } }], 7);
    await expect(repo.cancelarVenda(db, v1.venda.id, { supervisorId: 'sup', motivo: 'x', agora: AGORA })).rejects.toThrow('A ficha B2-002 já foi retirada no balcão');
    await repo.cancelarVenda(db, v2.venda.id, { supervisorId: 'sup', motivo: 'Desistiu', agora: AGORA });
    await expect(repo.cancelarVenda(db, v2.venda.id, { supervisorId: 'sup', motivo: 'x', agora: AGORA })).rejects.toThrow('Venda já cancelada');
    await expect(repo.cancelarVenda(db, 'nao-existe', { supervisorId: 'sup', motivo: 'x', agora: AGORA })).rejects.toThrow('Venda não encontrada');
    lista = await repo.listarVendas(db, 's1', 1);
    expect(lista).toHaveLength(1);
    expect(lista[0].status).toBe('cancelada');
    expect((await repo.listarVendas(db, 's1'))[1].fichas[1].baixada).toBe(true);
    const r = await repo.resumoDaSessao(db, await repo.sessaoAberta(db));
    expect(r).toMatchObject({ vendas: 1, canceladas: 1 });
    expect((await fila(db)).map((f) => f.tipo)).toEqual(['sessoes', 'vendas', 'vendas', 'reimpressoes', 'cancelamentos']);
  });

  it('fila: pendentes, erros, contagem e limpeza', async () => {
    const db = await novoBanco();
    await repo.abrirSessao(db, { id: 's1', operador_id: 'op', abertura_centavos: 0, aberta_em: AGORA });
    await vender(db, 's1');
    const [a, b] = await repo.pendentes(db);
    await repo.marcarErro(db, b.seq, 'Total não confere');
    expect(await repo.contarFila(db)).toEqual({ pendentes: 1, erros: 1 });
    expect((await repo.pendentes(db, 10)).map((p) => p.seq)).toEqual([a.seq]);
    expect(await repo.listarErros(db)).toEqual([expect.objectContaining({ seq: b.seq, tipo: 'vendas', erro: 'Total não confere' })]);
    await repo.limparErros(db);
    expect(await repo.contarFila(db)).toEqual({ pendentes: 2, erros: 0 });
    await repo.removerDaFila(db, [a.seq, b.seq]);
    expect(await repo.contarFila(db)).toEqual({ pendentes: 0, erros: 0 });
  });

  it('feed registra baixas e cancelamentos remotos (sem duplicar) e o cursor', async () => {
    const db = await novoBanco();
    const eventos = [
      { tipo: 'baixa', dados: { codigo: 'B2-001', baixada_em: AGORA } },
      { tipo: 'baixa', dados: { codigo: 'B2-001', baixada_em: AGORA } },
      { tipo: 'cancelamento', dados: { codigos: ['L3-001', 'L3-002'] } },
      { tipo: 'outro', dados: {} },
    ];
    await repo.aplicarFeed(db, eventos, 12);
    expect(await db.getAllAsync('SELECT codigo FROM baixas_remotas')).toEqual([{ codigo: 'B2-001' }]);
    expect((await db.getAllAsync('SELECT codigo FROM canceladas_remotas ORDER BY codigo')).map((r) => r.codigo)).toEqual(['L3-001', 'L3-002']);
    expect(await repo.ler(db, 'cursor')).toBe(12);
  });

  it('resetar apaga tudo', async () => {
    const db = await novoBanco();
    await repo.gravar(db, 'x', 1);
    await repo.abrirSessao(db, { id: 's1', operador_id: 'op', abertura_centavos: 0, aberta_em: AGORA });
    await repo.resetar(db);
    expect(await repo.ler(db, 'x')).toBeNull();
    expect(await repo.contarFila(db)).toEqual({ pendentes: 0, erros: 0 });
  });
});
