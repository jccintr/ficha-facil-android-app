// Teste de fumaça: cada tela renderiza com um estado típico e responde aos toques principais.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

// Toques e digitação dentro de act, deixando as promessas da tela (PIN, gravação, impressão) terminarem lá dentro.
const esperar = () => new Promise((r) => setTimeout(r, 10));
const assentar = () => act(esperar);
const toque = async (el) => { fireEvent.press(el); await assentar(); };
const digitar = async (el, texto) => { fireEvent.changeText(el, texto); await assentar(); };
async function renderizar(el) {
  const r = render(el);
  await assentar();
  return r;
}
const { catalogo, itens, setores } = require('./fixtures');

jest.mock('expo-router', () => {
  const router = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
  return { router, useFocusEffect: (fn) => require('react').useEffect(fn, [fn]), Redirect: ({ href }) => require('react').createElement(require('react-native').Text, null, `redirect:${href}`), Stack: () => null };
});
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
const mockServidor = { API_URL: 'http://192.168.0.10:3000', SEM_SERVIDOR: 'Este app foi compilado sem o endereço do servidor.' };
jest.mock('../src/lib/servidor', () => mockServidor);
const mockCamera = { permissao: { granted: true, canAskAgain: true }, pedir: jest.fn(), props: null };
jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [mockCamera.permissao, mockCamera.pedir],
  CameraView: (props) => { mockCamera.props = props; return null; },
}));
jest.mock('../src/lib/pin', () => ({ verificarPin: jest.fn(async (pin) => pin === '1111') }));
jest.mock('../src/lib/uuid', () => {
  let n = 0;
  return { uuid: () => `u${(n += 1)}`, agora: () => '2027-02-13T22:47:00.000Z' };
});

const mockApp = {};
jest.mock('../src/state/app', () => ({ useApp: () => mockApp }));

const { router } = require('expo-router');

const operadores = [
  { id: 'op', nome: 'Ana', papel: 'operador', pin_hash: 'h' },
  { id: 'sup', nome: 'Bia', papel: 'supervisor', pin_hash: 'h' },
];
const cat = { ...catalogo, operadores };
const mapas = { itens: new Map(itens.map((i) => [i.id, i])), setores: new Map(setores.map((s) => [s.id, s])) };
const resumo = { vendas: 2, canceladas: 0, totalVendido: 3000, porForma: { dinheiro: 2000, pix: 1000, debito: 0, credito: 0 }, suprimentos: 0, sangrias: 0, esperadoDinheiro: 12000 };

function estado(extra = {}) {
  Object.keys(mockApp).forEach((k) => delete mockApp[k]);
  Object.assign(mockApp, {
    pronto: true, pareado: true, config: { aparelho: { id: 'ap2' } }, catalogo: cat, operador: operadores[0], sessao: { id: 's1' },
    sync: { pendentes: 2, erros: 0, online: true, ultima: null, mensagem: null, revogado: false },
    carrinho: { linhas: [{ itemId: 'xbur', quantidade: 1 }, { itemId: 'cerv', quantidade: 2 }], modos: {} },
    nomeCliente: '', mapas, impressoraCfg: { endereco: 'SIMULADA', cortar: false },
    impressora: { temBluetooth: false, listar: jest.fn(async () => [{ name: 'Simulada', address: 'SIMULADA' }]) },
    setOperador: jest.fn(), setCarrinho: jest.fn(), setNomeCliente: jest.fn(), parear: jest.fn(async () => {}), desparear: jest.fn(),
    sincronizarAgora: jest.fn(async () => {}), configurarImpressora: jest.fn(), imprimirTeste: jest.fn(async () => {}),
    abrirCaixa: jest.fn(async () => {}), movimentar: jest.fn(async () => {}),
    fecharCaixa: jest.fn(async () => ({ resumo, informado: 12000, erroImpressao: null })),
    registrarVenda: jest.fn(async (pagamentos) => ({ venda: { total_centavos: 4500, pagamentos }, fichas: [{ id: 'f1', codigo: 'L2-001' }, { id: 'f2', codigo: 'B2-001' }] })),
    imprimirFichas: jest.fn(async (fichas, prog) => { prog(fichas.length, fichas.length); }),
    reimprimir: jest.fn(async () => {}), cancelarVenda: jest.fn(async () => {}),
    listarVendas: jest.fn(async () => [{
      id: 'v1', numero_local: 1, total_centavos: 2500, status: 'ativa', criada_em: '2027-02-13T22:47:00.000Z', nome_cliente: 'MARIA',
      fichas: [{ id: 'f1', codigo: 'L2-001', impressoes: 0, baixada: false, impressao: { itens: [{ nome: 'X-BURGER', codigo: 'XBUR', quantidade: 1 }] } }, { id: 'f2', codigo: 'L2-002', impressoes: 1, baixada: true, impressao: { itens: [{ nome: 'X-BURGER', codigo: 'XBUR', quantidade: 1 }] } }, { id: 'f3', codigo: 'L2-003', impressoes: 1, baixada: false, impressao: { itens: [{ nome: 'X-SALADA', codigo: 'XSAL', quantidade: 2 }] } }],
    }]),
    listarErros: jest.fn(async () => [{ seq: 1, tipo: 'vendas', erro: 'Total não confere' }]),
    tentarErrosDeNovo: jest.fn(async () => {}),
    ...extra,
  });
}

beforeEach(() => { jest.clearAllMocks(); estado(); });

it('início redireciona conforme o estado', async () => {
  const Inicio = require('../src/app/index').default;
  const casos = [
    [{ pronto: false }, null],
    [{ pareado: false }, '/configurar'],
    [{ catalogo: { ...cat, aparelho: { ...cat.aparelho, modo: 'balcao' } } }, '/balcao'],
    [{ catalogo: { ...cat, aparelho: { ...cat.aparelho, modo: 'balcao' } }, operador: null }, '/login'],
    [{ operador: null }, '/login'],
    [{ sessao: null }, '/abertura'],
    [{}, '/venda'],
  ];
  for (const [extra, destino] of casos) {
    estado(extra);
    const { toJSON, unmount } = await renderizar(<Inicio />);
    if (destino) expect(JSON.stringify(toJSON())).toContain(`redirect:${destino}`);
    unmount();
  }
});

it('configurar pareia o aparelho', async () => {
  estado({ config: null });
  const Tela = require('../src/app/configurar').default;
  await renderizar(<Tela />);
  await digitar(screen.getByDisplayValue(''), '12a3456');
  await toque(screen.getByText('Parear aparelho'));
  await waitFor(() => expect(mockApp.parear).toHaveBeenCalledWith('123456'));
  expect(router.replace).toHaveBeenCalledWith('/');
  expect(screen.getByText('http://192.168.0.10:3000')).toBeTruthy(); // o servidor aparece, mas não se edita
  expect(screen.queryByText('Endereço do servidor')).toBeNull();
});

it('configurar sem o endereço no build avisa e não deixa parear', async () => {
  estado({ config: null });
  mockServidor.API_URL = '';
  try {
    const Tela = require('../src/app/configurar').default;
    await renderizar(<Tela />);
    expect(screen.getByText(/compilado sem o endereço/)).toBeTruthy();
    expect(screen.queryByText('Testar conexão')).toBeNull();
    await digitar(screen.getByDisplayValue(''), '123456');
    expect(screen.getByRole('button', { name: 'Parear aparelho' }).props.accessibilityState).toEqual({ disabled: true });
  } finally {
    mockServidor.API_URL = 'http://192.168.0.10:3000';
  }
});

it('login confere o PIN do operador', async () => {
  const Tela = require('../src/app/login').default;
  await renderizar(<Tela />);
  await toque(screen.getByText('Ana'));
  for (const t of ['1', '2', '3', '4']) await toque(screen.getByText(t));
  await toque(screen.getByText('Entrar'));
  expect(await screen.findByText('PIN incorreto')).toBeTruthy();
  for (const t of ['1', '1', '1', '1']) await toque(screen.getByText(t));
  await toque(screen.getByText('Entrar'));
  await waitFor(() => expect(mockApp.setOperador).toHaveBeenCalledWith(operadores[0]));
});

it('abertura de caixa com fundo de troco', async () => {
  const Tela = require('../src/app/abertura').default;
  await renderizar(<Tela />);
  for (const t of ['5', '0', '0', '0']) await toque(screen.getByText(t));
  expect(screen.getByText('R$ 50,00')).toBeTruthy();
  await toque(screen.getAllByText('Abrir caixa').at(-1));
  await waitFor(() => expect(mockApp.abrirCaixa).toHaveBeenCalledWith(5000));
});

it('venda mostra itens, total e carrinho', async () => {
  const Tela = require('../src/app/venda').default;
  await renderizar(<Tela />);
  expect(screen.getByText('X-Burger')).toBeTruthy();
  expect(screen.getByText('R$ 45,00')).toBeTruthy();
  expect(screen.getByText('3 ficha(s) · toque para ver')).toBeTruthy();
  await toque(screen.getByText('X-Burger'));
  expect(mockApp.setCarrinho).toHaveBeenCalled();
  await toque(screen.getByText('Bebidas'));
  await toque(screen.getByText('3 ficha(s) · toque para ver'));
  expect(screen.getByText('1 ficha com tudo + canhoto')).toBeTruthy();
  expect(screen.getByText('2 ficha(s), uma por unidade')).toBeTruthy();
  await toque(screen.getByText('Separadas'));
  expect(mockApp.setCarrinho).toHaveBeenLastCalledWith(expect.objectContaining({ modos: { sB: 'unica' } }));
  await toque(screen.getAllByText('+')[0]);
  await toque(screen.getAllByText('−')[0]);
  await toque(screen.getAllByText('✕')[0]);
  await toque(screen.getByText('Limpar'));
  await toque(screen.getByText('Cobrar'));
  expect(router.push).toHaveBeenCalledWith('/pagamento');
});

it('pagamento em dinheiro com troco, grava, imprime e conclui', async () => {
  const Tela = require('../src/app/pagamento').default;
  await renderizar(<Tela />);
  expect(screen.getByText('Nome do cliente (sai no canhoto, opcional)')).toBeTruthy();
  await toque(screen.getByText('R$ 50'));
  await toque(await screen.findByText('Confirmar e imprimir'));
  expect(await screen.findByText('Venda concluída')).toBeTruthy();
  expect(screen.getByText('R$ 5,00')).toBeTruthy();
  expect(mockApp.registrarVenda).toHaveBeenCalledWith([{ id: expect.any(String), forma: 'dinheiro', valor_centavos: 4500, recebido_centavos: 5000 }]);
  await toque(screen.getByText('Nova venda'));
  expect(router.replace).toHaveBeenCalledWith('/venda');
});

it('pagamento: falha na impressão permite tentar de novo', async () => {
  mockApp.imprimirFichas = jest.fn().mockRejectedValueOnce(new Error('Impressora desligada')).mockResolvedValueOnce();
  const Tela = require('../src/app/pagamento').default;
  await renderizar(<Tela />);
  await toque(screen.getByText('Pix'));
  await toque(screen.getByText('Pix: valor exato R$ 45,00'));
  await toque(await screen.findByText('Confirmar e imprimir'));
  expect(await screen.findByText('Impressora desligada')).toBeTruthy();
  await toque(screen.getByText('Tentar imprimir de novo'));
  expect(await screen.findByText('Venda concluída')).toBeTruthy();
});

it('últimas vendas: imprime a que falhou, pede supervisor para 2ª via e cancelamento', async () => {
  const Tela = require('../src/app/vendas').default;
  await renderizar(<Tela />);
  await toque(await screen.findByText('L2-001'));
  await waitFor(() => expect(mockApp.reimprimir).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1' }), operadores[0]));
  await toque(await screen.findByText('L2-002'));
  expect(await screen.findByText('2ª via da ficha L2-002')).toBeTruthy();
  for (const t of ['1', '1', '1', '1']) await toque(screen.getAllByText(t).at(-1));
  await toque(screen.getByText('Entrar'));
  await waitFor(() => expect(mockApp.reimprimir).toHaveBeenCalledWith(expect.objectContaining({ id: 'f2' }), operadores[1]));
  await toque(await screen.findByText('Cancelar venda'));
  await digitar(screen.getByDisplayValue(''), 'Cliente desistiu');
  await toque(screen.getByText('Continuar'));
  expect(await screen.findByText('Autorizar cancelamento')).toBeTruthy();
  for (const t of ['1', '1', '1', '1']) await toque(screen.getAllByText(t).at(-1));
  await toque(screen.getByText('Entrar'));
  await waitFor(() => expect(mockApp.cancelarVenda).toHaveBeenCalledWith('v1', operadores[1], 'Cliente desistiu'));
});

it('movimentos registram sangria', async () => {
  const Tela = require('../src/app/movimentos').default;
  await renderizar(<Tela />);
  for (const t of ['2', '0', '0', '0', '0']) await toque(screen.getByText(t));
  await toque(screen.getByText('Registrar'));
  await waitFor(() => expect(mockApp.movimentar).toHaveBeenCalledWith('sangria', 20000, ''));
  expect(await screen.findByText('Sangria de R$ 200,00 registrado.')).toBeTruthy();
});

it('fechamento pede confirmação e mostra o resumo', async () => {
  const { Alert } = require('react-native');
  const spy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botoes) => botoes[1].onPress());
  const Tela = require('../src/app/fechamento').default;
  await renderizar(<Tela />);
  for (const t of ['1', '2', '0', '0', '0']) await toque(screen.getByText(t));
  await toque(screen.getAllByText('Fechar caixa').at(-1));
  expect(await screen.findByText('Caixa fechado')).toBeTruthy();
  expect(mockApp.fecharCaixa).toHaveBeenCalledWith(12000);
  expect(screen.getByText('Diferença')).toBeTruthy();
  await toque(screen.getByText('Concluir'));
  expect(mockApp.setOperador).toHaveBeenCalledWith(null);
  spy.mockRestore();
});

it('impressora, sincronização, menu e balcão renderizam', async () => {
  const Impressora = require('../src/app/impressora').default;
  const { unmount } = await renderizar(<Impressora />);
  expect(await screen.findByText('SIMULADA')).toBeTruthy();
  await toque(screen.getByText('Imprimir página de teste'));
  expect(await screen.findByText('Página de teste enviada.')).toBeTruthy();
  unmount();

  const Sync = require('../src/app/sincronizacao').default;
  const s = await renderizar(<Sync />);
  expect(await screen.findByText('• vendas: Total não confere')).toBeTruthy();
  await toque(screen.getByText('Sincronizar agora'));
  await waitFor(() => expect(mockApp.sincronizarAgora).toHaveBeenCalled());
  s.unmount();

  const Menu = require('../src/app/menu').default;
  const m = await renderizar(<Menu />);
  await toque(screen.getByText('Fechar caixa'));
  expect(router.push).toHaveBeenCalledWith('/fechamento');
  m.unmount();
});

describe('balcão', () => {
  const catBalcao = { ...cat, aparelho: { id: 'b1', numero: 9, nome: 'Balcão lanches', modo: 'balcao', setores: ['sL'] } };
  const valida = { id: 'r1', resultado: 'valida', titulo: 'Pode entregar', codigo: 'L2-027', setor: 'Lanches', itens: [{ codigo: 'XBUR', quantidade: 2, nome: 'X-Burger' }], em: '2027-02-13T22:47:00.000Z' };
  const usada = { ...valida, id: 'r2', resultado: 'recusada', titulo: 'Ficha já utilizada', anterior: { baixada_em: '2027-02-13T22:40:00.000Z', onde: 'Balcão 2' } };
  const aviso = { ...valida, id: 'r3', resultado: 'aviso', titulo: 'Esta ficha é de Bebidas', detalhe: 'Este balcão entrega Lanches.', itens: [] };
  const lixo = { id: 'r4', resultado: 'recusada', titulo: 'Ficha não reconhecida', codigo: null, setor: null, itens: [], em: '2027-02-13T22:49:00.000Z' };
  const ler = async (data) => { await act(async () => { mockCamera.props.onBarcodeScanned({ data }); await esperar(); }); };

  beforeEach(() => {
    mockCamera.permissao = { granted: true, canAskAgain: true };
    estado({ catalogo: catBalcao, balcao: { entregues: 3, recusadas: 1 }, lerFicha: jest.fn(async () => valida), listarBaixas: jest.fn(async () => [valida, usada, aviso, lixo]) });
  });

  it('lê o QR, mostra o que entregar e não relê a mesma ficha parada na câmera', async () => {
    const Balcao = require('../src/app/balcao').default;
    await renderizar(<Balcao />);
    expect(screen.getByText(/Lanches · Ana/)).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    await ler('QR-1');
    expect(mockApp.lerFicha).toHaveBeenCalledWith({ qr: 'QR-1' });
    expect(screen.getByText('Pode entregar')).toBeTruthy();
    expect(screen.getByText(/X-Burger/)).toBeTruthy();
    expect(mockCamera.props.onBarcodeScanned).toBeUndefined(); // câmera pausada enquanto o resultado está na tela
    await toque(screen.getByLabelText(/Pode entregar/));
    expect(screen.queryByText('Pode entregar')).toBeNull();
    await ler('QR-1');
    expect(mockApp.lerFicha).toHaveBeenCalledTimes(1);

    mockApp.lerFicha.mockResolvedValueOnce(usada);
    await ler('QR-2');
    expect(screen.getByText('Ficha já utilizada')).toBeTruthy();
    expect(screen.getByText(/no Balcão 2\./)).toBeTruthy();
    await toque(screen.getByLabelText(/já utilizada/));

    mockApp.lerFicha.mockResolvedValueOnce({ ...usada, anterior: { baixada_em: usada.anterior.baixada_em, onde: 'neste balcão' } });
    await ler('QR-3');
    expect(screen.getByText(/neste balcão\./)).toBeTruthy();
    await toque(screen.getByLabelText(/já utilizada/));

    mockApp.lerFicha.mockResolvedValueOnce({ ...usada, anterior: { baixada_em: usada.anterior.baixada_em, onde: null } });
    await ler('QR-4');
    await toque(screen.getByLabelText(/já utilizada/));

    mockApp.lerFicha.mockResolvedValueOnce(aviso);
    await ler('QR-5');
    expect(screen.getByText('Este balcão entrega Lanches.')).toBeTruthy();
    await toque(screen.getByLabelText(/Bebidas/));

    mockApp.lerFicha.mockResolvedValueOnce(lixo);
    await ler('QR-6');
    expect(screen.getByText('Ficha não reconhecida')).toBeTruthy();
    await toque(screen.getByLabelText(/não reconhecida/));

    mockApp.lerFicha.mockRejectedValueOnce(new Error('disco cheio'));
    await ler('QR-7');
    expect(screen.getByText(/disco cheio/)).toBeTruthy();
  });

  it('código digitado, lanterna, trocar operador e atalhos', async () => {
    estado({ catalogo: { ...catBalcao, aparelho: { ...catBalcao.aparelho, setores: [] }, evento: { ...cat.evento, status: 'rascunho' } }, balcao: { entregues: 1, recusadas: 0 }, lerFicha: jest.fn(async () => valida) });
    const Balcao = require('../src/app/balcao').default;
    await renderizar(<Balcao />);
    expect(screen.getByText(/Todos os setores/)).toBeTruthy();
    expect(screen.getByText(/Evento em preparação/)).toBeTruthy();
    await toque(screen.getByText('Lanterna'));
    expect(mockCamera.props.enableTorch).toBe(true);
    await toque(screen.getByLabelText('Desligar a lanterna'));

    await toque(screen.getByText('Digitar código'));
    await toque(screen.getByText('Cancelar'));
    await toque(screen.getByText('Digitar código'));
    await digitar(screen.getByPlaceholderText('L2-027'), 'l2-27');
    await toque(screen.getByText('Conferir'));
    expect(mockApp.lerFicha).toHaveBeenCalledWith({ digitado: 'l2-27' });
    await toque(screen.getByLabelText(/Pode entregar/));

    await toque(screen.getByText('Histórico'));
    expect(router.push).toHaveBeenCalledWith('/historico');
    await toque(screen.getByText('Configurações'));
    expect(router.push).toHaveBeenCalledWith('/sincronizacao');
    await toque(screen.getByText('Trocar operador'));
    expect(mockApp.setOperador).toHaveBeenCalledWith(null);
  });

  it('pede a câmera e, se negada de vez, leva às configurações', async () => {
    const Balcao = require('../src/app/balcao').default;
    mockCamera.permissao = null;
    const a = await renderizar(<Balcao />);
    expect(screen.queryByText('Permitir a câmera')).toBeNull();
    a.unmount();
    mockCamera.permissao = { granted: false, canAskAgain: true };
    const b = await renderizar(<Balcao />);
    await toque(screen.getByText('Permitir a câmera'));
    expect(mockCamera.pedir).toHaveBeenCalled();
    b.unmount();
    mockCamera.permissao = { granted: false, canAskAgain: false };
    const { Linking } = require('react-native');
    const abrir = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderizar(<Balcao />);
    await toque(screen.getByText('Abrir as configurações do Android'));
    expect(abrir).toHaveBeenCalled();
  });

  it('histórico filtra entregues e recusadas', async () => {
    const Historico = require('../src/app/historico').default;
    await renderizar(<Historico />);
    expect(screen.getByText('3 entregues · 1 recusadas')).toBeTruthy();
    expect(screen.getByText('sem código')).toBeTruthy();
    expect(screen.getByText(/Já entregue às .* \(Balcão 2\)/)).toBeTruthy();
    await toque(screen.getByText('Recusadas'));
    expect(screen.queryByText('Pode entregar')).toBeNull();
    await toque(screen.getByText('Entregues'));
    expect(screen.queryByText('Ficha já utilizada')).toBeNull();
    mockApp.listarBaixas.mockResolvedValueOnce([]);
    await toque(screen.getByText('Todas'));
  });

  it('histórico vazio e login do balcão', async () => {
    mockApp.listarBaixas = jest.fn(async () => { throw new Error('x'); });
    const Historico = require('../src/app/historico').default;
    const h = await renderizar(<Historico />);
    expect(screen.getByText('Nenhuma leitura ainda.')).toBeTruthy();
    await toque(screen.getByText('Recusadas'));
    expect(screen.getByText('Nenhuma leitura aqui.')).toBeTruthy();
    h.unmount();
    const Login = require('../src/app/login').default;
    await renderizar(<Login />);
    expect(screen.getByText('Quem está no balcão?')).toBeTruthy();
  });
});

it('depois de desparear (ou trocar de operador), as telas que ficaram na pilha não quebram', async () => {
  const telas = ['login', 'balcao', 'historico', 'menu', 'abertura', 'venda', 'pagamento', 'vendas', 'movimentos', 'fechamento'];
  for (const nome of telas) {
    estado({ catalogo: null, operador: null, sessao: null });
    const Tela = require(`../src/app/${nome}`).default;
    const { toJSON, unmount } = await renderizar(<Tela />);
    expect(toJSON()).toBeNull();
    unmount();
  }
  estado({ operador: null });
  const Balcao = require('../src/app/balcao').default;
  expect((await renderizar(<Balcao />)).toJSON()).toBeNull();
  expect(require('../src/app/venda').default.displayName).toBe('Protegida(Venda)');
});

it('a faixa da barra de status tem a cor do cabeçalho (ou do fundo, sem cabeçalho)', async () => {
  const { Tela } = require('../src/ui/componentes');
  const { cores } = require('../src/ui/tema');
  const { StyleSheet } = require('react-native');
  const cor = (json) => StyleSheet.flatten(json.props.style).backgroundColor;
  const com = await renderizar(<Tela titulo="Menu" />);
  expect(cor(com.toJSON())).toBe(cores.superficie);
  com.unmount();
  const sem = await renderizar(<Tela />);
  expect(cor(sem.toJSON())).toBe(cores.fundo);
});
