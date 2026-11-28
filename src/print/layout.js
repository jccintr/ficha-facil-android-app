import { formatBRL } from '../domain/money.js';
import { montarQr } from '../domain/qr.js';
import { rotuloForma } from '../domain/pagamento.js';

const dd = (n) => String(n).padStart(2, '0');

/** "24/02/27 21:47" no horário do aparelho. */
export function dataHoraCurta(iso) {
  const d = new Date(iso);
  return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}/${dd(d.getFullYear() % 100)} ${horaCurta(iso)}`;
}

/** "21:47" no horário do aparelho. */
export function horaCurta(iso) {
  const d = new Date(iso);
  return `${dd(d.getHours())}:${dd(d.getMinutes())}`;
}

const COLUNAS = 32;

/** "Cx 1 - Ana": o nome do operador é encurtado se não couber na linha. */
export function linhaCaixa(caixa, operador) {
  const base = `Cx ${caixa}`;
  if (!operador) return base;
  const espaco = COLUNAS - base.length - 3;
  return espaco > 0 ? `${base} - ${operador.slice(0, espaco)}` : base;
}

const rotuloItem = (i) => (i.quantidade > 1 ? `${i.quantidade}x ${i.nome}` : i.nome);

/**
 * Blocos de uma ficha: cabeçalho, item(ns), código grande, QR opcional, valor, data e hora, caixa e operador;
 * nos setores de preparo, o canhoto destacável com código e nome do cliente.
 *
 * @param {object} ficha   { codigo, quantidade, valor_centavos, tem_canhoto, criada_em,
 *                           impressao: { itens: [{ nome, codigo, quantidade }], nome_cliente, unica, operador } }
 * @param {object} evento  { nome_curto, codigo, qr_ativo, chaves_qr }
 * @param {object} opcoes  { caixa, segundaVia }
 */
export function blocosFicha(ficha, evento, { caixa, segundaVia = false }) {
  const { itens, nome_cliente: nome, unica, operador } = ficha.impressao;
  const b = [{ t: 'text', text: evento.nome_curto, align: 'center' }];
  // ficha do modo treino: marcada em cima e embaixo, para ninguém aceitar no balcão de um evento de verdade
  if (evento.treino) b.push({ t: 'text', text: '*** TREINO - SEM VALOR ***', align: 'center', bold: true });
  b.push({ t: 'feed', n: 1 });
  if (segundaVia) b.push({ t: 'text', text: '*** 2a VIA ***', align: 'center', bold: true });
  // itens sempre centralizados, em negrito e com altura dupla (meio-termo entre a fonte normal e a grande)
  for (const i of itens) b.push({ t: 'text', text: itens.length === 1 ? rotuloItem(i) : `${i.quantidade}x ${i.nome}`, align: 'center', bold: true, size: 'alto' });
  b.push({ t: 'feed', n: 1 }); // respiro entre os itens e o código
  b.push({ t: 'text', text: ficha.codigo, align: 'center', bold: true, size: 2 });
  if (evento.qr_ativo) {
    const qr = montarQr({ evento: evento.codigo, codigo: ficha.codigo, itens: itens.map((i) => ({ codigo: i.codigo, quantidade: i.quantidade })) }, evento.chaves_qr[0]);
    b.push({ t: 'qr', data: qr, size: 4 });
  }
  b.push({ t: 'text', text: formatBRL(ficha.valor_centavos), align: 'center', bold: true });
  b.push({ t: 'text', text: dataHoraCurta(ficha.criada_em), align: 'center' });
  b.push({ t: 'text', text: linhaCaixa(caixa, operador), align: 'center' });
  if (unica) b.push({ t: 'text', text: 'RETIRADA UNICA - todos os itens', align: 'center' });
  if (ficha.tem_canhoto) {
    // espaço em cima e embaixo para cortar o canhoto com folga
    b.push({ t: 'feed', n: 2 }, { t: 'text', text: '- - - - - destaque - - - - -', align: 'center' }, { t: 'feed', n: 2 });
    b.push({ t: 'pair', left: 'CANHOTO', right: ficha.codigo, bold: true });
    b.push({ t: 'pair', left: itens.length === 1 ? rotuloItem(itens[0]) : `${ficha.quantidade} itens`, right: (nome ?? '').toUpperCase() });
    b.push({ t: 'text', text: `Aguarde ser chamado. ${horaCurta(ficha.criada_em)}` });
  }
  if (evento.treino) b.push({ t: 'text', text: 'FICHA DE TREINO', align: 'center', bold: true });
  b.push({ t: 'sep', char: '-' }, { t: 'feed', n: 2 }, { t: 'cut' });
  return b;
}

/** Comprovante de fechamento de caixa. */
export function blocosFechamento({ evento, caixa, operador, sessao, resumo, informado }) {
  const linha = (left, valor) => ({ t: 'pair', left, right: formatBRL(valor) });
  const diferenca = informado - resumo.esperadoDinheiro;
  return [
    { t: 'text', text: evento.nome_curto, align: 'center' },
    { t: 'text', text: evento.treino ? 'FECHAMENTO DE CAIXA - TREINO' : 'FECHAMENTO DE CAIXA', align: 'center', bold: true },
    { t: 'text', text: `Caixa ${caixa} - ${operador}`, align: 'center' },
    { t: 'text', text: `${dataHoraCurta(sessao.aberta_em)} a ${dataHoraCurta(sessao.fechada_em)}`, align: 'center' },
    { t: 'sep' },
    { t: 'pair', left: 'Vendas', right: String(resumo.vendas) },
    { t: 'pair', left: 'Canceladas', right: String(resumo.canceladas) },
    linha('Total vendido', resumo.totalVendido),
    { t: 'sep' },
    ...Object.entries(resumo.porForma).map(([forma, valor]) => linha(rotuloForma(forma), valor)),
    { t: 'sep' },
    linha('Fundo de troco', sessao.abertura_centavos),
    linha('Suprimentos', resumo.suprimentos),
    linha('Sangrias', -resumo.sangrias),
    { t: 'pair', left: 'Esperado em dinheiro', right: formatBRL(resumo.esperadoDinheiro), bold: true },
    { t: 'pair', left: 'Contado', right: formatBRL(informado), bold: true },
    { t: 'pair', left: diferenca === 0 ? 'Diferenca' : diferenca > 0 ? 'Sobra' : 'Falta', right: formatBRL(Math.abs(diferenca)), bold: true },
    { t: 'feed', n: 2 },
    { t: 'text', text: '____________________________', align: 'center' },
    { t: 'text', text: 'Assinatura', align: 'center' },
    { t: 'feed', n: 3 },
    { t: 'cut' },
  ];
}

/** Página de teste da impressora. */
export function blocosTeste({ evento, caixa }) {
  return [
    { t: 'text', text: 'FICHA FACIL', align: 'center', bold: true, size: 2 },
    { t: 'text', text: 'Teste de impressao', align: 'center' },
    { t: 'text', text: `${evento?.nome_curto ?? ''} - Caixa ${caixa ?? '-'}`, align: 'center' },
    { t: 'sep' },
    { t: 'text', text: '12345678901234567890123456789012' },
    { t: 'pair', left: 'Esquerda', right: 'Direita' },
    { t: 'qr', data: 'FICHA-FACIL-TESTE', size: 4 },
    { t: 'feed', n: 3 },
    { t: 'cut' },
  ];
}
