// Fluxo completo do AppProvider: SQLite de verdade (better-sqlite3), API e SecureStore simulados, impressora simulada.
import { act, renderHook, waitFor } from '@testing-library/react-native';
const { catalogo: catBase, itens } = require('./fixtures');

jest.mock('expo-secure-store', () => {
  const mem = new Map();
  return {
    getItemAsync: jest.fn(async (k) => mem.get(k) ?? null),
    setItemAsync: jest.fn(async (k, v) => { mem.set(k, v); }),
    deleteItemAsync: jest.fn(async (k) => { mem.delete(k); }),
  };
});
// o endereço da API vem do build (EXPO_PUBLIC_API_URL); aqui, o servidor simulado
const mockServidor = { API_URL: 'http://api', SEM_SERVIDOR: 'Este app foi compilado sem o endereço do servidor.' };
jest.mock('../src/lib/servidor', () => mockServidor);
jest.mock('../modules/bt-printer', () => ({ __esModule: true, default: null }));
jest.mock('../src/data/sqlite', () => ({
  abrirBanco: async () => {
    const db = await require('./sqlite').abrirBanco();
    await require('../src/data/repo').migrar(db);
    return db;
  },
}));
jest.mock('../src/lib/uuid', () => {
  let n = 0;
  return { uuid: () => `00000000-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`, agora: () => new Date().toISOString() };
});

const { AppProvider, useApp } = require('../src/state/app');
const { adicionar, carrinhoVazio } = require('../src/domain/carrinho');

const operador = { id: 'op', nome: 'Ana', papel: 'operador', pin_hash: 'x' };
const catalogo = { ...catBase, operadores: [operador] };

function servidor({ falharPush = false } = {}) {
  const lotes = [];
  global.fetch = jest.fn(async (url, opts) => {
    const path = url.replace('http://api', '');
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    if (path === '/app/parear') return ok({ token: 'tok', aparelho: catalogo.aparelho, evento: { id: 'ev', nome: 'Festa' } });
    if (path === '/app/catalogo') return ok(catalogo);
    if (path === '/app/sync/push') {
      if (falharPush) return { ok: false, status: 401, json: async () => ({ erro: 'Aparelho não pareado ou revogado' }) };
      const corpo = JSON.parse(opts.body);
      lotes.push(corpo);
      return ok({ aceitos: Object.fromEntries(Object.entries(corpo).map(([t, l]) => [t, l.map((x) => x.id ?? x.venda_id)])), rejeitados: [] });
    }
    if (path.startsWith('/app/sync/pull')) return ok({ eventos: [], cursor: 0, mais: false, catalogo_versao: 3, evento_status: 'ativo' });
    throw new Error(`rota inesperada ${path}`);
  });
  return lotes;
}

async function montar() {
  const hook = await renderHook(() => useApp(), { wrapper: AppProvider });
  await waitFor(() => expect(hook.result.current.pronto).toBe(true));
  return hook;
}

afterEach(() => { delete global.fetch; });

it('pareia, abre o caixa, vende, imprime, sincroniza e fecha', async () => {
  const lotes = servidor();
  const { result, unmount } = await montar();
  expect(result.current.pareado).toBe(false);

  await act(() => result.current.parear('123456'));
  expect(global.fetch.mock.calls[0][0]).toBe('http://api/app/parear');
  expect(result.current.pareado).toBe(true);
  expect(result.current.catalogo.evento.codigo).toBe('DEMO');

  await act(async () => {
    result.current.setOperador(operador);
    await result.current.configurarImpressora({ endereco: 'SIMULADA', nome: 'Simulada' });
  });
  await act(() => result.current.abrirCaixa(10000));
  expect(result.current.sessao).toMatchObject({ operador_id: 'op', abertura_centavos: 10000 });

  await act(async () => {
    const item = (id) => itens.find((i) => i.id === id);
    result.current.setCarrinho(adicionar(adicionar(adicionar(carrinhoVazio(), item('xbur'), 2), item('xsal')), item('cerv'), 3));
    result.current.setNomeCliente('Maria');
  });
  let venda;
  await act(async () => {
    venda = await result.current.registrarVenda([{ id: 'p', forma: 'dinheiro', valor_centavos: 10800, recebido_centavos: 11000 }]);
  });
  expect(venda.fichas.map((f) => f.codigo)).toEqual(['L2-001', 'B2-001', 'B2-002', 'B2-003']);
  expect(result.current.carrinho.linhas).toEqual([]);
  expect(result.current.nomeCliente).toBe('');

  const progresso = [];
  await act(() => result.current.imprimirFichas(venda.fichas, (f, t) => progresso.push(`${f}/${t}`)));
  expect(progresso).toEqual(['1/4', '2/4', '3/4', '4/4']);
  expect(result.current.simulacao).toContain('2x X-BURGER');
  expect(result.current.simulacao).toContain('Cx 2 - Ana');
  expect(result.current.simulacao).toContain('CANHOTO');
  expect(result.current.simulacao).toContain('MARIA');
  await act(async () => result.current.fecharSimulacao());
  expect(result.current.simulacao).toBeNull();

  await act(() => result.current.reimprimir({ ...venda.fichas[0], impressoes: 1 }, operador));
  expect(result.current.simulacao).toContain('2a VIA');
  await act(() => result.current.movimentar('sangria', 3000, 'cofre'));

  await act(() => result.current.sincronizarAgora());
  await waitFor(() => expect(result.current.sync.pendentes).toBe(0));
  const enviado = lotes.flatMap((l) => Object.entries(l).flatMap(([t, xs]) => xs.map(() => t)));
  expect(enviado).toEqual(expect.arrayContaining(['sessoes', 'vendas', 'reimpressoes', 'movimentos']));
  expect(result.current.sync).toMatchObject({ online: true, revogado: false, erros: 0 });

  const vendas = await result.current.listarVendas();
  expect(vendas[0].fichas.map((f) => [f.codigo, f.impressoes])).toEqual([['B2-001', 1], ['B2-002', 1], ['B2-003', 1], ['L2-001', 2]]);
  expect(await result.current.resumoCaixa()).toMatchObject({ vendas: 1, totalVendido: 10800, sangrias: 3000 });
  await act(() => result.current.cancelarVenda(vendas[0].id, operador, 'erro'));
  expect((await result.current.listarVendas())[0].status).toBe('cancelada');
  expect(await result.current.listarErros()).toEqual([]);
  await act(() => result.current.tentarErrosDeNovo());

  let fechamento;
  await act(async () => { fechamento = await result.current.fecharCaixa(7000); });
  expect(fechamento).toMatchObject({ informado: 7000, erroImpressao: null, resumo: { esperadoDinheiro: 10000 - 3000 } });
  expect(result.current.sessao).toBeNull();
  expect(result.current.simulacao).toContain('FECHAMENTO DE CAIXA');

  await act(() => result.current.imprimirTeste());
  expect(result.current.simulacao).toContain('Teste de impressao');

  await act(() => result.current.desparear());
  expect(result.current.pareado).toBe(false);
  unmount();
});

it('aparelho revogado e impressora não escolhida aparecem no estado', async () => {
  servidor({ falharPush: true });
  const { result, unmount } = await montar();
  await act(() => result.current.parear('123456'));
  await act(async () => { result.current.setOperador(operador); });
  await act(() => result.current.abrirCaixa(0));
  await act(() => result.current.sincronizarAgora());
  await waitFor(() => expect(result.current.sync.revogado).toBe(true));
  expect(result.current.sync.mensagem).toMatch(/revogado/);
  let r;
  await act(async () => { r = await result.current.fecharCaixa(0); });
  expect(r.erroImpressao).toBe('Escolha uma impressora no menu.');
  unmount();
});

it('app compilado sem o endereço do servidor não pareia', async () => {
  servidor();
  mockServidor.API_URL = '';
  try {
    const { result, unmount } = await montar();
    await expect(result.current.parear('123456')).rejects.toThrow('sem o endereço do servidor');
    expect(global.fetch).not.toHaveBeenCalled();
    unmount();
  } finally {
    mockServidor.API_URL = 'http://api';
  }
});
