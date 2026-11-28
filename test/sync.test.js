import * as repo from '../src/data/repo';
import { atualizarCatalogo, enviar, receber, sincronizar } from '../src/sync/engine';
const { abrirBanco } = require('./sqlite');
const { catalogo, AGORA } = require('./fixtures');

async function comFila() {
  const db = await abrirBanco();
  await repo.migrar(db);
  await repo.abrirSessao(db, { id: 's1', operador_id: 'op', abertura_centavos: 0, aberta_em: AGORA });
  await repo.registrarMovimento(db, { id: 'm1', sessao_id: 's1', tipo: 'sangria', valor_centavos: 100, operador_id: 'op', criado_em: AGORA });
  await repo.registrarMovimento(db, { id: 'm2', sessao_id: 's1', tipo: 'sangria', valor_centavos: 100, operador_id: 'op', criado_em: AGORA });
  return db;
}

describe('enviar', () => {
  it('agrupa por tipo, remove os aceitos e marca os recusados', async () => {
    const db = await comFila();
    const lotes = [];
    const api = {
      push: jest.fn(async (corpo) => {
        lotes.push(corpo);
        return { aceitos: { sessoes: ['s1'], movimentos: ['m1'] }, rejeitados: [{ tipo: 'movimentos', id: 'm2', erro: 'Sessão de caixa não encontrada' }] };
      }),
    };
    expect(await enviar(db, api)).toEqual({ aceitos: 2, recusados: 1 });
    expect(lotes[0].sessoes.map((s) => s.id)).toEqual(['s1']);
    expect(lotes[0].movimentos.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(lotes[0].vendas).toEqual([]);
    expect(await repo.listarErros(db)).toEqual([expect.objectContaining({ ref: 'm2', erro: 'Sessão de caixa não encontrada' })]);
    expect(await repo.contarFila(db)).toEqual({ pendentes: 0, erros: 1 });
    // a fila vazia não chama a API
    expect(await enviar(db, api)).toEqual({ aceitos: 0, recusados: 0 });
    expect(api.push).toHaveBeenCalledTimes(1);
  });

  it('envia em vários lotes e trata registro que o servidor não confirmou', async () => {
    const db = await comFila();
    const api = {
      push: jest.fn(async (corpo) => ({
        aceitos: { ...Object.fromEntries(Object.entries(corpo).map(([t, l]) => [t, l.map((x) => x.id)])), movimentos: corpo.movimentos.filter((m) => m.id !== 'm2').map((m) => m.id) },
        rejeitados: [],
      })),
    };
    expect(await enviar(db, api, { lote: 1 })).toEqual({ aceitos: 2, recusados: 1 });
    expect(api.push).toHaveBeenCalledTimes(3);
    expect((await repo.listarErros(db))[0].erro).toBe('Não confirmado pelo servidor');
  });

  it('falha de rede interrompe sem perder a fila', async () => {
    const db = await comFila();
    await expect(enviar(db, { push: async () => { throw new Error('offline'); } })).rejects.toThrow('offline');
    expect(await repo.contarFila(db)).toEqual({ pendentes: 3, erros: 0 });
  });
});

describe('receber e catálogo', () => {
  it('pagina o feed até o fim e guarda o cursor', async () => {
    const db = await abrirBanco();
    await repo.migrar(db);
    const pull = jest.fn()
      .mockResolvedValueOnce({ eventos: [{ seq: 1, tipo: 'baixa', dados: { codigo: 'B2-001', baixada_em: AGORA } }], cursor: 1, mais: true, catalogo_versao: 3, evento_status: 'ativo' })
      .mockResolvedValueOnce({ eventos: [], cursor: 1, mais: false, catalogo_versao: 4, evento_status: 'encerrado' });
    expect(await receber(db, { pull })).toEqual({ recebidos: 1, catalogoVersao: 4, eventoStatus: 'encerrado' });
    expect(pull.mock.calls).toEqual([[0], [1]]);
    expect(await repo.ler(db, 'cursor')).toBe(1);
  });

  it('só baixa o catálogo quando a versão muda ou quando não há nenhum', async () => {
    const db = await abrirBanco();
    await repo.migrar(db);
    const api = { catalogo: jest.fn(async () => catalogo) };
    expect(await atualizarCatalogo(db, api, 3)).toEqual(catalogo);
    expect(await atualizarCatalogo(db, api, 3)).toEqual(catalogo);
    expect(api.catalogo).toHaveBeenCalledTimes(1);
    await atualizarCatalogo(db, api, 4);
    await atualizarCatalogo(db, api, undefined);
    expect(api.catalogo).toHaveBeenCalledTimes(3);
  });

  it('sincronizar faz o ciclo completo', async () => {
    const db = await comFila();
    const api = {
      push: async (corpo) => ({ aceitos: Object.fromEntries(Object.entries(corpo).map(([t, l]) => [t, l.map((x) => x.id)])), rejeitados: [] }),
      pull: async () => ({ eventos: [], cursor: 0, mais: false, catalogo_versao: 3, evento_status: 'ativo' }),
      catalogo: async () => catalogo,
    };
    const r = await sincronizar(db, api);
    expect(r).toMatchObject({ aceitos: 3, recusados: 0, recebidos: 0, eventoStatus: 'ativo', catalogo, em: expect.any(String) });
  });
});
