import { lerQr } from './qr.js';

/*
 * Baixa no balcão: a ficha é entregue inteira (sem baixa parcial) e tudo é decidido no aparelho, sem internet.
 * Ordem das recusas: não reconhecida → outro evento → outro setor → cancelada → já utilizada.
 */

const CODIGO_RE = /^([A-Z])(\d{1,2})-(\d{3,})$/;

export const RESULTADOS = {
  valida: 'valida',
  recusada: 'recusada', // vermelho
  aviso: 'aviso', // amarelo: ficha boa, mas de outro balcão
};

/** "l2-27", " L2-027 " → "L2-027". null se não for um código de ficha. */
export function normalizarCodigo(texto) {
  const m = /^([A-Z])(\d{1,2})-(\d+)$/.exec(String(texto ?? '').toUpperCase().replace(/\s+/g, ''));
  if (!m) return null;
  return `${m[1]}${Number(m[2])}-${m[3].padStart(3, '0')}`;
}

/**
 * O que foi lido ou digitado: { origem: 'qr' | 'digitado', codigo, itens|null } ou { recusa, ... } quando
 * nem dá para saber qual é a ficha (essas recusas não vão para a API, que só aceita código válido).
 */
export function interpretar(entrada, evento) {
  if (entrada.digitado !== undefined) {
    const codigo = normalizarCodigo(entrada.digitado);
    return codigo ? { origem: 'digitado', codigo, itens: null } : { recusa: 'codigo_invalido' };
  }
  const texto = String(entrada.qr ?? '');
  const partes = texto.split('|');
  if (partes[0] === 'FF2' && partes.length === 5 && partes[1] !== evento.codigo) return { recusa: 'outro_evento', eventoLido: partes[1] };
  const lido = lerQr(texto, evento.chaves_qr ?? []);
  if (!lido || !CODIGO_RE.test(lido.codigo)) return { recusa: 'nao_reconhecida' };
  return { origem: 'qr', codigo: lido.codigo, itens: lido.itens };
}

const MENSAGENS = {
  nao_reconhecida: 'Ficha não reconhecida',
  codigo_invalido: 'Código inválido',
  outro_evento: 'Ficha de outro evento',
  setor_desconhecido: 'Setor desconhecido',
  outro_setor: 'Ficha de outro setor',
  cancelada: 'Ficha cancelada no caixa',
  ja_utilizada: 'Ficha já utilizada',
};

/**
 * Decide a baixa. `anterior` ({ baixada_em, onde }) e `cancelada` vêm do banco local
 * (baixas deste balcão + feed dos outros aparelhos).
 */
export function avaliar({ lido, catalogo, anterior = null, cancelada = false }) {
  if (lido.recusa) return { resultado: RESULTADOS.recusada, motivo: lido.recusa, titulo: MENSAGENS[lido.recusa], codigo: null, itens: [] };
  const { codigo, origem } = lido;
  const prefixo = codigo[0];
  const setor = catalogo.setores.find((s) => s.prefixo === prefixo);
  const base = { codigo, origem, setor: setor?.nome ?? null, itens: descreverItens(lido.itens, setor, catalogo.itens) };
  const recusar = (motivo, extra = {}) => ({ ...base, resultado: RESULTADOS.recusada, motivo, titulo: MENSAGENS[motivo], ...extra });

  if (!setor) return recusar('setor_desconhecido');
  const atendidos = catalogo.aparelho.setores ?? [];
  if (atendidos.length && !atendidos.includes(setor.id)) {
    const meus = catalogo.setores.filter((s) => atendidos.includes(s.id)).map((s) => s.nome);
    return { ...base, resultado: RESULTADOS.aviso, motivo: 'outro_setor', titulo: `Esta ficha é de ${setor.nome}`, detalhe: `Este balcão entrega ${juntar(meus)}.` };
  }
  if (cancelada) return recusar('cancelada', { detalhe: 'A venda desta ficha foi cancelada. Não entregue.' });
  if (anterior) return recusar('ja_utilizada', { anterior });
  return { ...base, resultado: RESULTADOS.valida, motivo: null, titulo: origem === 'qr' ? 'Pode entregar' : 'Confira no papel e entregue' };
}

function descreverItens(itensLidos, setor, itensCatalogo) {
  if (!itensLidos) return [];
  return itensLidos.map(({ codigo, quantidade }) => {
    const item = itensCatalogo.find((i) => i.codigo === codigo && (!setor || i.setor_id === setor.id));
    return { codigo, quantidade, nome: item?.nome ?? codigo };
  });
}

const juntar = (nomes) => (nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0] ?? '');

/** Texto curto que a API guarda na baixa recusada (até 60 caracteres). */
export function motivoParaApi(r) {
  return (r.motivo === 'outro_setor' ? `Outro setor (${r.setor})` : MENSAGENS[r.motivo]).slice(0, 60);
}

/** Só vai para a API o que tem código de ficha (as não reconhecidas ficam no histórico local). */
export const vaiParaApi = (r) => Boolean(r.codigo);
