/** Código da ficha: <prefixo do setor><nº do caixa>-<sequencial com ao menos 3 dígitos>. Ex.: L2-027 */
export const formatCodigo = (prefixo, caixa, seq) => `${prefixo}${caixa}-${String(seq).padStart(3, '0')}`;
