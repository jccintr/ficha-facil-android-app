import { formatCodigo } from './codigo.js';
import { porSetor } from './carrinho.js';
import { resumo } from './pagamento.js';

/**
 * Monta a venda no formato do POST /app/sync/push e as fichas a imprimir.
 * Por setor: modo 'unica' gera uma ficha com todos os itens do setor; 'individual', uma ficha por unidade.
 * Puro: recebe as sequências atuais e devolve as novas.
 *
 * @param {object} p
 * @param {{linhas: object[], modos: object}} p.carrinho
 * @param {Map} p.itens       id → item do catálogo
 * @param {Map} p.setores     id → setor do catálogo
 * @param {object[]} p.pagamentos
 * @param {object} p.sequencias  prefixo → último número usado
 * @param {number} p.numeroLocal número desta venda no aparelho
 * @param {number} p.caixa       número do aparelho
 * @param {string} p.operadorNome sai impresso na ficha
 * @param {() => string} p.uuid
 * @param {string} p.agora       ISO 8601
 */
export function montarVenda({ carrinho, itens, setores, pagamentos, sequencias, numeroLocal, caixa, sessaoId, operadorId, operadorNome, nomeCliente, uuid, agora }) {
  const grupos = porSetor(carrinho, { itens, setores });
  if (!grupos.length) throw new Error('Carrinho vazio');
  const totalCentavos = grupos.reduce((s, g) => s + g.linhas.reduce((n, l) => n + l.subtotal, 0), 0);
  const r = resumo(totalCentavos, pagamentos);
  if (!r.completo) throw new Error('Pagamento incompleto');

  const seq = { ...sequencias };
  const proximo = (prefixo) => {
    seq[prefixo] = (seq[prefixo] ?? 0) + 1;
    return formatCodigo(prefixo, caixa, seq[prefixo]);
  };
  const nome = nomeCliente?.trim() || null;
  const vendaItens = [];
  const fichas = [];

  for (const { setor, modo, linhas } of grupos) {
    const preparo = setor.tipo === 'preparo';
    const partes = linhas.map((l) => {
      const vi = { id: uuid(), item_id: l.item.id, quantidade: l.quantidade, preco_unitario_centavos: l.item.preco_centavos };
      vendaItens.push(vi);
      return { vi, item: l.item };
    });
    // cada ficha é uma lista de { vi, item, quantidade }
    const conteudos = modo === 'unica'
      ? [partes.map((p) => ({ ...p, quantidade: p.vi.quantidade }))]
      : partes.flatMap((p) => Array.from({ length: p.vi.quantidade }, () => [{ ...p, quantidade: 1 }]));
    for (const conteudo of conteudos) {
      const quantidade = conteudo.reduce((s, c) => s + c.quantidade, 0);
      fichas.push({
        id: uuid(),
        codigo: proximo(setor.prefixo),
        quantidade,
        valor_centavos: conteudo.reduce((s, c) => s + c.quantidade * c.vi.preco_unitario_centavos, 0),
        tem_canhoto: preparo,
        itens: conteudo.map((c) => ({ venda_item_id: c.vi.id, quantidade: c.quantidade })),
        // dados só para a impressão (não vão para a API)
        impressao: {
          itens: conteudo.map((c) => ({ nome: c.item.nome_impressao, codigo: c.item.codigo, quantidade: c.quantidade })),
          setor: setor.nome,
          nome_cliente: preparo ? nome : null,
          unica: quantidade > 1,
          operador: operadorNome ?? null,
        },
      });
    }
  }
  const venda = {
    id: uuid(),
    sessao_id: sessaoId,
    operador_id: operadorId,
    numero_local: numeroLocal,
    nome_cliente: nome,
    total_centavos: totalCentavos,
    troco_centavos: r.troco,
    criada_em: agora,
    itens: vendaItens,
    pagamentos,
    fichas: fichas.map(({ impressao: _i, quantidade: _q, ...f }) => f),
  };
  return { venda, fichas: fichas.map((f) => ({ ...f, criada_em: agora })), sequencias: seq };
}

/** "2x X-BURGER, 1x X-SALADA" */
export const descreverItens = (itensImpressao) => itensImpressao.map((i) => `${i.quantidade}x ${i.nome}`).join(', ');
