import { somar } from './money.js';

export const FORMAS = [
  { forma: 'dinheiro', rotulo: 'Dinheiro' },
  { forma: 'pix', rotulo: 'Pix' },
  { forma: 'debito', rotulo: 'Débito' },
  { forma: 'credito', rotulo: 'Crédito' },
];

export const rotuloForma = (forma) => FORMAS.find((f) => f.forma === forma)?.rotulo ?? forma;

/** Situação dos pagamentos em relação ao total da venda. */
export function resumo(totalCentavos, pagamentos) {
  const pago = somar(pagamentos, (p) => p.valor_centavos);
  const troco = somar(pagamentos, (p) => (p.forma === 'dinheiro' ? p.recebido_centavos - p.valor_centavos : 0));
  return { total: totalCentavos, pago, falta: totalCentavos - pago, troco, completo: pago === totalCentavos };
}

/**
 * Adiciona um pagamento. Dinheiro aceita valor acima do que falta (vira troco);
 * as outras formas são limitadas ao que falta. Valor zero ou venda já quitada não mudam nada.
 * `id` é o identificador do pagamento (UUID).
 */
export function adicionarPagamento(totalCentavos, pagamentos, forma, digitado, id) {
  const { falta } = resumo(totalCentavos, pagamentos);
  if (digitado <= 0 || falta <= 0) return pagamentos;
  const valor = Math.min(digitado, falta);
  const pagamento = forma === 'dinheiro'
    ? { id, forma, valor_centavos: valor, recebido_centavos: digitado }
    : { id, forma, valor_centavos: valor };
  return [...pagamentos, pagamento];
}

export const removerPagamento = (pagamentos, id) => pagamentos.filter((p) => p.id !== id);
