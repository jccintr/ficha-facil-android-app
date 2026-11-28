import { digitosParaCentavos, formatBRL, somar } from '../src/domain/money';
import { formatCodigo } from '../src/domain/codigo';
import * as c from '../src/domain/carrinho';
import { adicionarPagamento, FORMAS, removerPagamento, resumo, rotuloForma } from '../src/domain/pagamento';
import { descreverItens, montarVenda } from '../src/domain/venda';
import { dinheiroEmCaixa, resumoSessao } from '../src/domain/caixa';
import { assinar, lerQr, montarQr } from '../src/domain/qr';
import { createHmac } from 'node:crypto';
const { mapas, setores, itens, uuid, AGORA } = require('./fixtures');

const [lanches, bebidas] = setores;
const [xbur, xsal, cerv, refr] = itens;

describe('dinheiro', () => {
  it('formata em reais', () => {
    expect(formatBRL(0)).toBe('R$ 0,00');
    expect(formatBRL(5)).toBe('R$ 0,05');
    expect(formatBRL(123456789)).toBe('R$ 1.234.567,89');
    expect(formatBRL(-2500)).toBe('-R$ 25,00');
  });

  it('converte dígitos digitados em centavos', () => {
    expect(digitosParaCentavos('')).toBe(0);
    expect(digitosParaCentavos('0050')).toBe(50);
    expect(digitosParaCentavos('12,34')).toBe(1234);
    expect(digitosParaCentavos('12345678901')).toBe(123456789);
    expect(somar([{ v: 1 }, { v: 2 }], (x) => x.v)).toBe(3);
  });

  it('formata o código da ficha', () => {
    expect(formatCodigo('L', 2, 7)).toBe('L2-007');
    expect(formatCodigo('B', 12, 1234)).toBe('B12-1234');
  });
});

describe('carrinho', () => {
  it('adiciona, soma, decrementa e remove', () => {
    let k = c.carrinhoVazio();
    k = c.adicionar(k, xbur);
    k = c.adicionar(k, xbur, 2);
    k = c.adicionar(k, cerv);
    k = c.adicionar(k, refr);
    k = c.adicionar(k, refr);
    k = c.decrementar(k, 'refr');
    expect(k.linhas).toEqual([
      { itemId: 'xbur', quantidade: 3 },
      { itemId: 'cerv', quantidade: 1 },
      { itemId: 'refr', quantidade: 1 },
    ]);
    const { itens: mapa } = mapas();
    expect(c.total(k, mapa)).toBe(3 * 2500 + 1000 + 600);
    expect(c.detalhar(k, mapa)[0]).toMatchObject({ subtotal: 7500, item: xbur });
    k = c.decrementar(k, 'refr');
    k = c.decrementar(k, 'xbur');
    expect(k.linhas.map((l) => [l.itemId, l.quantidade])).toEqual([['xbur', 2], ['cerv', 1]]);
    expect(c.remover(k, 'xbur').linhas).toHaveLength(1);
  });

  it('agrupa por setor com o modo padrão do setor e deixa alternar', () => {
    const m = mapas();
    let k = c.adicionar(c.adicionar(c.adicionar(c.carrinhoVazio(), cerv, 3), xbur, 2), xsal);
    expect(c.porSetor(k, m).map((g) => [g.setor.prefixo, g.modo, g.linhas.length])).toEqual([['B', 'individual', 1], ['L', 'unica', 2]]);
    expect(c.contarFichas(k, m)).toBe(3 + 1);
    k = c.alternarModo(k, lanches);
    expect(c.modoDoSetor(k, lanches)).toBe('individual');
    expect(c.contarFichas(k, m)).toBe(3 + 3);
    k = c.alternarModo(c.alternarModo(k, lanches), bebidas);
    expect(c.contarFichas(k, m)).toBe(1 + 1);
    expect(c.remover(k, 'cerv').modos).toEqual(k.modos);
    // catálogo antigo, sem modo_padrao no setor: preparo em ficha única, o resto separado
    const { modo_padrao: _a, ...lanchesAntigo } = lanches;
    const { modo_padrao: _b, ...bebidasAntigo } = bebidas;
    expect(c.modoDoSetor(c.carrinhoVazio(), lanchesAntigo)).toBe('unica');
    expect(c.modoDoSetor(c.carrinhoVazio(), bebidasAntigo)).toBe('individual');
  });
});

describe('pagamento', () => {
  it('dinheiro gera troco; outras formas ficam limitadas ao que falta', () => {
    let p = adicionarPagamento(5000, [], 'pix', 2000, 'p1');
    expect(resumo(5000, p)).toMatchObject({ pago: 2000, falta: 3000, troco: 0, completo: false });
    p = adicionarPagamento(5000, p, 'credito', 9999, 'p2');
    expect(p[1]).toEqual({ id: 'p2', forma: 'credito', valor_centavos: 3000 });
    expect(resumo(5000, p).completo).toBe(true);
    let d = adicionarPagamento(3600, [], 'dinheiro', 5000, 'd1');
    expect(d).toEqual([{ id: 'd1', forma: 'dinheiro', valor_centavos: 3600, recebido_centavos: 5000 }]);
    expect(resumo(3600, d)).toMatchObject({ troco: 1400, completo: true });
    expect(adicionarPagamento(3600, d, 'pix', 100, 'x')).toBe(d);
    expect(adicionarPagamento(3600, [], 'pix', 0, 'x')).toEqual([]);
    d = removerPagamento(d, 'd1');
    expect(d).toEqual([]);
    expect(rotuloForma('debito')).toBe('Débito');
    expect(rotuloForma('outra')).toBe('outra');
    expect(FORMAS).toHaveLength(4);
  });
});

describe('montarVenda', () => {
  const base = () => ({ ...mapas(), sessaoId: 's1', operadorId: 'op1', operadorNome: 'Ana', numeroLocal: 7, caixa: 2, uuid, agora: AGORA });

  it('lanches numa ficha única com itens diferentes; bebidas uma ficha por unidade', () => {
    let k = c.carrinhoVazio();
    k = c.adicionar(k, xbur, 2);
    k = c.adicionar(k, xsal);
    k = c.adicionar(k, refr, 2);
    const pagamentos = [{ id: 'p', forma: 'dinheiro', valor_centavos: 9000, recebido_centavos: 10000 }];
    const r = montarVenda({ ...base(), carrinho: k, pagamentos, sequencias: { B: 113 }, nomeCliente: '  Maria ' });
    expect(r.sequencias).toEqual({ L: 1, B: 115 });
    expect(r.fichas.map((f) => [f.codigo, f.quantidade, f.valor_centavos, f.tem_canhoto])).toEqual([
      ['L2-001', 3, 7800, true], ['B2-114', 1, 600, false], ['B2-115', 1, 600, false],
    ]);
    expect(r.fichas[0].impressao).toEqual({
      itens: [{ nome: 'X-BURGER', codigo: 'XBUR', quantidade: 2 }, { nome: 'X-SALADA', codigo: 'XSAL', quantidade: 1 }],
      setor: 'Lanches', nome_cliente: 'Maria', unica: true, operador: 'Ana',
    });
    expect(r.fichas[1].impressao).toMatchObject({ nome_cliente: null, unica: false });
    expect(r.fichas[0].criada_em).toBe(AGORA);
    expect(r.venda).toMatchObject({ sessao_id: 's1', operador_id: 'op1', numero_local: 7, nome_cliente: 'Maria', total_centavos: 9000, troco_centavos: 1000, criada_em: AGORA });
    const [viX, viS, viR] = r.venda.itens;
    expect(r.venda.itens.map((i) => [i.item_id, i.quantidade])).toEqual([['xbur', 2], ['xsal', 1], ['refr', 2]]);
    expect(r.venda.fichas[0]).toEqual({ id: expect.any(String), codigo: 'L2-001', valor_centavos: 7800, tem_canhoto: true, itens: [{ venda_item_id: viX.id, quantidade: 2 }, { venda_item_id: viS.id, quantidade: 1 }] });
    expect(r.venda.fichas[1].itens).toEqual([{ venda_item_id: viR.id, quantidade: 1 }]);
    expect(descreverItens(r.fichas[0].impressao.itens)).toBe('2x X-BURGER, 1x X-SALADA');
  });

  it('separar lanches gera uma ficha por unidade; juntar bebidas gera uma ficha só', () => {
    let k = c.adicionar(c.adicionar(c.carrinhoVazio(), xbur, 2), cerv, 3);
    k = c.alternarModo(c.alternarModo(k, lanches), bebidas);
    const r = montarVenda({ ...base(), carrinho: k, pagamentos: [{ id: 'p', forma: 'pix', valor_centavos: 8000 }], sequencias: {}, nomeCliente: '', operadorNome: undefined });
    expect(r.fichas.map((f) => [f.codigo, f.quantidade])).toEqual([['L2-001', 1], ['L2-002', 1], ['B2-001', 3]]);
    expect(r.fichas[0].impressao).toMatchObject({ unica: false, operador: null });
    expect(r.fichas[2].impressao.unica).toBe(true);
    expect(r.venda.nome_cliente).toBeNull();
  });

  it('recusa carrinho vazio e pagamento incompleto', () => {
    expect(() => montarVenda({ ...base(), carrinho: c.carrinhoVazio(), pagamentos: [], sequencias: {} })).toThrow('Carrinho vazio');
    const k = c.adicionar(c.carrinhoVazio(), refr);
    expect(() => montarVenda({ ...base(), carrinho: k, pagamentos: [], sequencias: {} })).toThrow('Pagamento incompleto');
  });
});

describe('resumo do caixa', () => {
  it('calcula esperado em dinheiro e totais por forma', () => {
    const r = resumoSessao({
      aberturaCentavos: 10000,
      vendas: [
        { status: 'ativa', total_centavos: 3000, pagamentos: [{ forma: 'dinheiro', valor_centavos: 2000 }, { forma: 'pix', valor_centavos: 1000 }] },
        { status: 'cancelada', total_centavos: 999, pagamentos: [{ forma: 'dinheiro', valor_centavos: 999 }] },
        { total_centavos: 500, pagamentos: [{ forma: 'credito', valor_centavos: 500 }] },
      ],
      movimentos: [{ tipo: 'suprimento', valor_centavos: 5000 }, { tipo: 'sangria', valor_centavos: 3000 }],
    });
    expect(r).toEqual({
      vendas: 2, canceladas: 1, totalVendido: 3500, porForma: { dinheiro: 2000, pix: 1000, debito: 0, credito: 500 },
      suprimentos: 5000, sangrias: 3000, esperadoDinheiro: 14000,
    });
    expect(dinheiroEmCaixa(r)).toBe(14000);
  });
});

describe('QR', () => {
  it('assina igual à API (HMAC-SHA256) e valida com qualquer chave do evento', () => {
    const conteudo = 'FF2|DEMO|L2-027|XBUR:2,XSAL:1';
    expect(assinar(conteudo, 'k')).toBe(createHmac('sha256', 'k').update(conteudo).digest('hex').slice(0, 12));
    const dados = { evento: 'DEMO', codigo: 'L2-027', itens: [{ codigo: 'XBUR', quantidade: 2 }, { codigo: 'XSAL', quantidade: 1 }] };
    const qr = montarQr(dados, 'antiga');
    expect(qr).toBe(`${conteudo}|${assinar(conteudo, 'antiga')}`);
    expect(lerQr(qr, ['nova', 'antiga'])).toEqual(dados);
    expect(lerQr(qr, ['nova'])).toBeNull();
    expect(lerQr('FF2|a', ['k'])).toBeNull();
    expect(lerQr(qr.replace('FF2', 'FF1'), ['antiga'])).toBeNull();
    expect(lerQr(qr.replace('XBUR:2', 'XBUR:x'), ['antiga'])).toBeNull();
  });
});

describe('modo treino', () => {
  const { situacaoTreino, assertCabeNoTreino } = require('../src/domain/treino');
  it('conta pelo maior entre aparelho e servidor e barra o que passa do limite', () => {
    expect(situacaoTreino({ treino: false })).toBeNull();
    expect(situacaoTreino(null)).toBeNull();
    expect(situacaoTreino({ treino: true, limite_fichas_treino: 15, fichas_emitidas: 4 }, 2)).toEqual({ limite: 15, usadas: 4, restantes: 11 });
    expect(situacaoTreino({ treino: true }, 20)).toEqual({ limite: 15, usadas: 20, restantes: 0 });
    const s = situacaoTreino({ treino: true, limite_fichas_treino: 15, fichas_emitidas: 0 }, 13);
    expect(() => assertCabeNoTreino(s, 2)).not.toThrow();
    expect(() => assertCabeNoTreino(s, 3)).toThrow('Treino: restam 2 de 15 fichas. Tire itens da venda.');
    expect(() => assertCabeNoTreino({ limite: 15, usadas: 15, restantes: 0 }, 1)).toThrow('Treino encerrado: as 15 fichas de teste já foram usadas.');
    expect(() => assertCabeNoTreino(null, 99)).not.toThrow();
  });
});
