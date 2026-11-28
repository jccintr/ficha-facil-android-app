/**
 * Modo treino: o evento de teste aceita no máximo N fichas (15), contadas no aparelho — que vende sem internet —
 * e no servidor (que manda quantas já recebeu, para o app não "esquecer" depois de reinstalado).
 */
export function situacaoTreino(evento, emitidasNoAparelho = 0) {
  if (!evento?.treino) return null;
  const limite = evento.limite_fichas_treino ?? 15;
  const usadas = Math.max(emitidasNoAparelho, evento.fichas_emitidas ?? 0);
  return { limite, usadas, restantes: Math.max(0, limite - usadas) };
}

/** Barra a venda que passaria do limite do treino. */
export function assertCabeNoTreino(situacao, novasFichas) {
  if (!situacao || novasFichas <= situacao.restantes) return;
  throw new Error(situacao.restantes
    ? `Treino: restam ${situacao.restantes} de ${situacao.limite} fichas. Tire itens da venda.`
    : `Treino encerrado: as ${situacao.limite} fichas de teste já foram usadas.`);
}
