import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import BtPrinter from '../../modules/bt-printer';
import * as repo from '../data/repo';
import { abrirBanco } from '../data/sqlite';
import { ApiError, criarApi } from '../data/api';
import { sincronizar } from '../sync/engine';
import { carrinhoVazio } from '../domain/carrinho';
import { montarVenda } from '../domain/venda';
import { assertCabeNoTreino, situacaoTreino } from '../domain/treino';
import { interpretar } from '../domain/baixa';
import { criarImpressora } from '../print/impressora';
import { blocosFechamento, blocosFicha, blocosTeste } from '../print/layout';
import { agora, uuid } from '../lib/uuid';
import { API_URL, SEM_SERVIDOR } from '../lib/servidor';

const TOKEN = 'ficha-facil-token';
const INTERVALO_SYNC_MS = 30_000;
// o balcão sincroniza mais vezes: quanto antes souber das baixas dos outros, menos ficha entregue duas vezes
const INTERVALO_SYNC_BALCAO_MS = 10_000;

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

async function pedirPermissaoBluetooth() {
  if (Platform.OS !== 'android' || Platform.Version < 31) return true;
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

export function AppProvider({ children }) {
  const dbRef = useRef(null);
  const tokenRef = useRef(null);
  const sincronizandoRef = useRef(false);

  const [pronto, setPronto] = useState(false);
  const [config, setConfig] = useState(null); // { aparelho, evento } (o endereço da API vem do build: lib/servidor)
  const [catalogo, setCatalogo] = useState(null);
  const [operador, setOperador] = useState(null);
  const [sessao, setSessao] = useState(null);
  const [impressoraCfg, setImpressoraCfg] = useState({ endereco: null, nome: null, cortar: false });
  const [sync, setSync] = useState({ pendentes: 0, erros: 0, ultima: null, online: null, mensagem: null, revogado: false });
  const [simulacao, setSimulacao] = useState(null); // texto da última impressão simulada
  const [carrinho, setCarrinho] = useState(carrinhoVazio());
  const [nomeCliente, setNomeCliente] = useState('');
  const [fichasNoAparelho, setFichasNoAparelho] = useState(0); // para o limite do modo treino
  const [balcao, setBalcao] = useState({ entregues: 0, recusadas: 0 }); // contadores do modo Balcão

  // pareado ou não, o servidor é sempre o do build (um endereço antigo salvo no aparelho não vale mais)
  const pareadoAoServidor = Boolean(config);
  const api = useMemo(
    () => (API_URL && pareadoAoServidor ? criarApi({ baseUrl: API_URL, getToken: () => tokenRef.current }) : null),
    [pareadoAoServidor],
  );

  const impressora = useMemo(
    () => criarImpressora({ nativo: BtPrinter, pedirPermissao: pedirPermissaoBluetooth, aoSimular: setSimulacao, opcoes: { cortar: impressoraCfg.cortar } }),
    [impressoraCfg.cortar],
  );

  const atualizarContagem = useCallback(async () => {
    const c = await repo.contarFila(dbRef.current);
    setSync((s) => ({ ...s, ...c }));
  }, []);

  // ---- carga inicial
  useEffect(() => {
    (async () => {
      let db;
      try {
        db = await abrirBanco();
      } catch (err) {
        console.warn('Falha ao abrir o banco local', err);
        setSync((s) => ({ ...s, mensagem: `Erro ao abrir o banco local: ${err.message}. Feche e abra o app.` }));
        return;
      }
      dbRef.current = db;
      tokenRef.current = await SecureStore.getItemAsync(TOKEN);
      setConfig(await repo.ler(db, 'config'));
      setCatalogo(await repo.ler(db, 'catalogo'));
      setImpressoraCfg(await repo.ler(db, 'impressora', { endereco: null, nome: null, cortar: false }));
      setSessao(await repo.sessaoAberta(db));
      setFichasNoAparelho(await repo.contarFichas(db));
      setBalcao(await repo.contarBaixas(db));
      await atualizarContagem();
      setPronto(true);
    })();
  }, [atualizarContagem]);

  // ---- sincronização
  const sincronizarAgora = useCallback(async () => {
    if (!api || !tokenRef.current || sincronizandoRef.current) return null;
    sincronizandoRef.current = true;
    try {
      const r = await sincronizar(dbRef.current, api);
      setCatalogo(r.catalogo);
      setSync((s) => ({ ...s, ultima: r.em, online: true, revogado: false, mensagem: r.recusados ? `${r.recusados} registro(s) recusado(s) pelo servidor` : null }));
      return r;
    } catch (err) {
      const revogado = err instanceof ApiError && err.status === 401;
      setSync((s) => ({ ...s, online: err instanceof ApiError, revogado, mensagem: revogado ? 'Aparelho revogado no backoffice. Pareie de novo.' : err.message }));
      return null;
    } finally {
      sincronizandoRef.current = false;
      // roda em segundo plano (timer, retorno ao app): nunca deixa uma promessa rejeitada sem tratamento
      await atualizarContagem().catch((err) => console.warn('Falha ao contar a fila', err));
    }
  }, [api, atualizarContagem]);

  const modo = catalogo?.aparelho.modo;
  useEffect(() => {
    if (!pronto || !api) return undefined;
    sincronizarAgora();
    const timer = setInterval(sincronizarAgora, modo === 'balcao' ? INTERVALO_SYNC_BALCAO_MS : INTERVALO_SYNC_MS);
    const sub = AppState.addEventListener('change', (estado) => estado === 'active' && sincronizarAgora());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [pronto, api, sincronizarAgora, modo]);

  // ---- pareamento
  async function parear(codigo) {
    if (!API_URL) throw new Error(SEM_SERVIDOR);
    const r = await criarApi({ baseUrl: API_URL }).parear(codigo);
    const db = dbRef.current;
    await repo.resetar(db);
    await SecureStore.setItemAsync(TOKEN, r.token);
    tokenRef.current = r.token;
    const novoApi = criarApi({ baseUrl: API_URL, getToken: () => tokenRef.current });
    const cat = await novoApi.catalogo();
    await repo.salvarCatalogo(db, cat);
    const cfg = { aparelho: r.aparelho, evento: r.evento };
    await repo.gravar(db, 'config', cfg);
    await repo.gravar(db, 'impressora', impressoraCfg);
    setCatalogo(cat);
    setConfig(cfg);
    setOperador(null);
    setSessao(null);
    setFichasNoAparelho(0);
    setBalcao({ entregues: 0, recusadas: 0 });
    setSync({ pendentes: 0, erros: 0, ultima: null, online: true, mensagem: null, revogado: false });
  }

  async function desparear() {
    await SecureStore.deleteItemAsync(TOKEN);
    tokenRef.current = null;
    await repo.resetar(dbRef.current);
    setConfig(null);
    setCatalogo(null);
    setOperador(null);
    setSessao(null);
    setCarrinho(carrinhoVazio());
    setBalcao({ entregues: 0, recusadas: 0 });
    await atualizarContagem();
  }

  // ---- impressora
  async function configurarImpressora(cfg) {
    const novo = { ...impressoraCfg, ...cfg };
    await repo.gravar(dbRef.current, 'impressora', novo);
    setImpressoraCfg(novo);
  }

  const imprimir = (documentos, aoProgresso) => impressora.imprimir(impressoraCfg.endereco, documentos, aoProgresso);

  const caixaNumero = catalogo?.aparelho.numero;
  const docFicha = (ficha, segundaVia = false) => blocosFicha(ficha, catalogo.evento, { caixa: caixaNumero, segundaVia });

  // ---- caixa
  async function abrirCaixa(aberturaCentavos) {
    const s = { id: uuid(), operador_id: operador.id, abertura_centavos: aberturaCentavos, aberta_em: agora() };
    await repo.abrirSessao(dbRef.current, s);
    setSessao(await repo.sessaoAberta(dbRef.current));
    sincronizarAgora();
  }

  const resumoCaixa = () => repo.resumoDaSessao(dbRef.current, sessao);

  async function movimentar(tipo, valorCentavos, observacao) {
    await repo.registrarMovimento(dbRef.current, {
      id: uuid(), sessao_id: sessao.id, tipo, valor_centavos: valorCentavos, observacao: observacao || null, operador_id: operador.id, criado_em: agora(),
    });
    sincronizarAgora();
  }

  /** Fecha o caixa, imprime o comprovante e devolve o resumo. */
  async function fecharCaixa(informadoCentavos) {
    const db = dbRef.current;
    const resumo = await repo.resumoDaSessao(db, sessao);
    const fechada = await repo.fecharSessao(db, sessao.id, informadoCentavos, agora());
    const op = catalogo.operadores.find((o) => o.id === fechada.operador_id);
    setSessao(null);
    sincronizarAgora();
    let erroImpressao = null;
    try {
      await imprimir([blocosFechamento({ evento: catalogo.evento, caixa: caixaNumero, operador: op?.nome ?? '', sessao: fechada, resumo, informado: informadoCentavos })]);
    } catch (err) {
      erroImpressao = err.message;
    }
    return { resumo, informado: informadoCentavos, erroImpressao };
  }

  // ---- venda
  const mapas = useMemo(() => ({
    itens: new Map((catalogo?.itens ?? []).map((i) => [i.id, i])),
    setores: new Map((catalogo?.setores ?? []).map((s) => [s.id, s])),
  }), [catalogo]);

  const treino = situacaoTreino(catalogo?.evento, fichasNoAparelho);

  /** Grava a venda (offline) e devolve as fichas a imprimir. No treino, recusa a venda que passaria do limite. */
  async function registrarVenda(pagamentos) {
    const db = dbRef.current;
    const situacao = situacaoTreino(catalogo.evento, await repo.contarFichas(db));
    const resultado = await repo.registrarVenda(db, ({ sequencias, numeroLocal }) => {
      const r = montarVenda({
        carrinho, ...mapas, pagamentos, sequencias, numeroLocal, caixa: caixaNumero, sessaoId: sessao.id, operadorId: operador.id, operadorNome: operador.nome, nomeCliente, uuid, agora: agora(),
      });
      assertCabeNoTreino(situacao, r.fichas.length);
      return r;
    });
    setFichasNoAparelho(await repo.contarFichas(db));
    setCarrinho(carrinhoVazio());
    setNomeCliente('');
    sincronizarAgora();
    return resultado;
  }

  /** Imprime as fichas de uma venda, marcando cada uma como impressa assim que sai. */
  async function imprimirFichas(fichas, aoProgresso = () => {}) {
    await imprimir(fichas.map((f) => docFicha(f)), (feito, totalDocs) => {
      repo.marcarImpressas(dbRef.current, [fichas[feito - 1].id]).catch((err) => console.warn('Falha ao marcar ficha impressa', err));
      aoProgresso(feito, totalDocs);
    });
  }

  /** Reimpressão: a 1ª impressão que falhou sai normal; as seguintes, como 2ª via e auditadas. */
  async function reimprimir(ficha, autorizador) {
    const segunda = ficha.impressoes > 0;
    await imprimir([docFicha(ficha, segunda)]);
    if (segunda) await repo.registrarReimpressao(dbRef.current, { id: uuid(), fichaId: ficha.id, operadorId: autorizador.id, agora: agora() });
    else await repo.marcarImpressas(dbRef.current, [ficha.id]);
    sincronizarAgora();
  }

  async function cancelarVenda(vendaId, supervisor, motivo) {
    await repo.cancelarVenda(dbRef.current, vendaId, { supervisorId: supervisor.id, motivo, agora: agora() });
    sincronizarAgora();
  }

  const listarVendas = () => repo.listarVendas(dbRef.current, sessao.id);
  const listarErros = () => repo.listarErros(dbRef.current);
  async function tentarErrosDeNovo() {
    await repo.limparErros(dbRef.current);
    await sincronizarAgora();
  }

  // ---- balcão

  /** Lê uma ficha (`{ qr }` da câmera ou `{ digitado }`), decide e grava a baixa. Devolve o resultado para a tela. */
  async function lerFicha(entrada) {
    const db = dbRef.current;
    const lido = interpretar(entrada, catalogo.evento);
    const r = await repo.processarLeitura(db, { lido, catalogo, operadorId: operador.id, id: uuid(), agora: agora() });
    setBalcao(await repo.contarBaixas(db));
    sincronizarAgora();
    return r;
  }

  const listarBaixas = () => repo.listarBaixas(dbRef.current);

  const imprimirTeste = () => imprimir([blocosTeste({ evento: catalogo?.evento, caixa: caixaNumero })]);

  const valor = {
    pronto, config, catalogo, operador, sessao, sync, simulacao, impressora, impressoraCfg, carrinho, nomeCliente, mapas, treino,
    pareado: Boolean(config && catalogo && tokenRef.current),
    setOperador, setCarrinho, setNomeCliente, fecharSimulacao: () => setSimulacao(null),
    parear, desparear, sincronizarAgora, configurarImpressora, imprimirTeste,
    abrirCaixa, resumoCaixa, movimentar, fecharCaixa,
    registrarVenda, imprimirFichas, reimprimir, cancelarVenda, listarVendas, listarErros, tentarErrosDeNovo,
    balcao, lerFicha, listarBaixas,
  };
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
