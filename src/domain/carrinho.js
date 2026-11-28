/**
 * Carrinho do caixa. Imutável: cada operação devolve um novo carrinho.
 *   linhas: [{ itemId, quantidade }]
 *   modos:  { [setorId]: 'unica' | 'individual' } — como sairão as fichas de cada setor:
 *           'unica' = uma ficha com todos os itens do setor; 'individual' = uma ficha por unidade.
 *           Sem escolha do operador, vale o modo padrão do setor.
 */
export const carrinhoVazio = () => ({ linhas: [], modos: {} });

/** Sem modo no catálogo (catálogo antigo), preparo sai em ficha única e o resto separado. */
const modoPadrao = (setor) => setor.modo_padrao ?? (setor.tipo === 'preparo' ? 'unica' : 'individual');

export const modoDoSetor = (carrinho, setor) => carrinho.modos[setor.id] ?? modoPadrao(setor);

export function adicionar(carrinho, item, quantidade = 1) {
  const existe = carrinho.linhas.some((l) => l.itemId === item.id);
  const linhas = existe
    ? carrinho.linhas.map((l) => (l.itemId === item.id ? { ...l, quantidade: l.quantidade + quantidade } : l))
    : [...carrinho.linhas, { itemId: item.id, quantidade }];
  return { ...carrinho, linhas };
}

export function decrementar(carrinho, itemId) {
  return {
    ...carrinho,
    linhas: carrinho.linhas
      .map((l) => (l.itemId === itemId ? { ...l, quantidade: l.quantidade - 1 } : l))
      .filter((l) => l.quantidade > 0),
  };
}

export const remover = (carrinho, itemId) => ({ ...carrinho, linhas: carrinho.linhas.filter((l) => l.itemId !== itemId) });

/** Alterna o setor entre ficha única e uma ficha por unidade. */
export const alternarModo = (carrinho, setor) => ({
  ...carrinho,
  modos: { ...carrinho.modos, [setor.id]: modoDoSetor(carrinho, setor) === 'unica' ? 'individual' : 'unica' },
});

/** Linhas com os dados do item e o subtotal. `itens` é um Map id → item. */
export function detalhar(carrinho, itens) {
  return carrinho.linhas.map((l) => {
    const item = itens.get(l.itemId);
    return { ...l, item, subtotal: l.quantidade * item.preco_centavos };
  });
}

export const total = (carrinho, itens) => detalhar(carrinho, itens).reduce((s, l) => s + l.subtotal, 0);

/** Linhas agrupadas por setor, na ordem em que os setores entraram no carrinho, com o modo de cada um. */
export function porSetor(carrinho, { itens, setores }) {
  const grupos = new Map();
  for (const l of detalhar(carrinho, itens)) {
    const setor = setores.get(l.item.setor_id);
    if (!grupos.has(setor.id)) grupos.set(setor.id, { setor, modo: modoDoSetor(carrinho, setor), linhas: [] });
    grupos.get(setor.id).linhas.push(l);
  }
  return [...grupos.values()];
}

/** Quantas fichas a venda vai imprimir. */
export const contarFichas = (carrinho, mapas) =>
  porSetor(carrinho, mapas).reduce((s, g) => s + (g.modo === 'unica' ? 1 : g.linhas.reduce((n, l) => n + l.quantidade, 0)), 0);
