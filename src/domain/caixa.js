import { somar } from './money.js';

/**
 * Resumo de uma sessão de caixa a partir das vendas (payload da API) e dos movimentos.
 * Esperado em dinheiro = abertura + vendas em dinheiro + suprimentos − sangrias.
 */
export function resumoSessao({ aberturaCentavos, vendas, movimentos }) {
  const ativas = vendas.filter((v) => v.status !== 'cancelada');
  const porForma = { dinheiro: 0, pix: 0, debito: 0, credito: 0 };
  for (const v of ativas) for (const p of v.pagamentos) porForma[p.forma] += p.valor_centavos;
  const suprimentos = somar(movimentos.filter((m) => m.tipo === 'suprimento'), (m) => m.valor_centavos);
  const sangrias = somar(movimentos.filter((m) => m.tipo === 'sangria'), (m) => m.valor_centavos);
  return {
    vendas: ativas.length,
    canceladas: vendas.length - ativas.length,
    totalVendido: somar(ativas, (v) => v.total_centavos),
    porForma,
    suprimentos,
    sangrias,
    esperadoDinheiro: aberturaCentavos + porForma.dinheiro + suprimentos - sangrias,
  };
}

/** Dinheiro disponível para sangria (não deixa tirar mais do que há na gaveta). */
export const dinheiroEmCaixa = (r) => r.esperadoDinheiro;
