import { alinhar, par, paraAscii, quebrar } from '../src/print/texto';
import { largura, renderEscpos, renderTexto, toBase64 } from '../src/print/escpos';
import { blocosFechamento, blocosFicha, blocosTeste, dataHoraCurta, horaCurta, linhaCaixa } from '../src/print/layout';
import { lerQr } from '../src/domain/qr';
const { catalogo, AGORA } = require('./fixtures');

const bytes = (...b) => Array.from(b);
const contem = (arr, seq) => {
  const a = Array.from(arr);
  return a.some((_, i) => seq.every((v, j) => a[i + j] === v));
};

describe('texto', () => {
  it('converte para ASCII', () => {
    expect(paraAscii('Ação Pão Açaí — ÁÉÍÓÚ ç º · “x” ‘y’ …')).toBe('Acao Pao Acai - AEIOU c o - "x" \'y\' ...');
    expect(paraAscii('emoji 🎉')).toBe('emoji ?');
  });

  it('quebra por palavra e corta palavras gigantes', () => {
    expect(quebrar('um dois tres quatro', 9)).toEqual(['um dois', 'tres', 'quatro']);
    expect(quebrar('abcdefghijkl x', 5)).toEqual(['abcde', 'fghij', 'kl x']);
    expect(quebrar('ab abcdefghij', 5)).toEqual(['ab', 'abcde', 'fghij']);
    expect(quebrar('a\nb', 5)).toEqual(['a', 'b']);
    expect(quebrar('', 5)).toEqual(['']);
  });

  it('alinha e monta pares', () => {
    expect(alinhar('ab', 6, 'center')).toBe('  ab');
    expect(alinhar('ab', 6, 'right')).toBe('    ab');
    expect(alinhar('ab', 6, 'left')).toBe('ab');
    expect(alinhar('abcdefgh', 6, 'center')).toBe('abcdefgh');
    expect(par('Total', 'R$ 1,00', 16)).toBe('Total    R$ 1,00');
    expect(par('Um nome bem comprido', 'X', 10)).toBe('Um nome  X');
    expect(par('abc', 'muito longo', 8)).toBe(' muito longo');
  });
});

describe('ESC/POS', () => {
  it('gera os comandos de cada bloco', () => {
    const out = renderEscpos([
      { t: 'text', text: 'Olá', align: 'center', bold: true, size: 2 },
      { t: 'text', text: 'x' },
      { t: 'text', text: 'alto alto', size: 'alto' },
      { t: 'pair', left: 'A', right: 'B', bold: true },
      { t: 'pair', left: 'C', right: 'D' },
      { t: 'sep' },
      { t: 'sep', char: '=' },
      { t: 'qr', data: 'ABC' },
      { t: 'qr', data: 'D', size: 3 },
      { t: 'feed', n: 3 },
      { t: 'cut' },
    ], { colunas: 8, cortar: true });
    expect(out).toBeInstanceOf(Uint8Array);
    expect(Array.from(out.slice(0, 2))).toEqual([0x1b, 0x40]);
    expect(contem(out, bytes(0x1b, 0x61, 1, 0x1b, 0x45, 1, 0x1d, 0x21, 0x11, 0x1b, 0x20, 0, 0x4f, 0x6c, 0x61, 0x0a))).toBe(true); // "Ola"
    expect(contem(out, bytes(0x1d, 0x21, 0x00, 0x1b, 0x20, 0, ...Array.from('x', (ch) => ch.charCodeAt(0)), 0x0a))).toBe(true);
    expect(contem(out, bytes(0x1d, 0x21, 0x01, 0x1b, 0x20, 4, ...Array.from('alto', (ch) => ch.charCodeAt(0)), 0x0a, ...Array.from('alto', (ch) => ch.charCodeAt(0)), 0x0a))).toBe(true); // altura dupla + espaço entre letras, 6 colunas
    expect(contem(out, bytes(0x1d, 0x21, 0x00, 0x1b, 0x20, 0, 0x1b, 0x45, 0))).toBe(true); // volta ao normal
    expect(contem(out, Array.from('A      B', (ch) => ch.charCodeAt(0)))).toBe(true);
    expect(contem(out, Array.from('========', (ch) => ch.charCodeAt(0)))).toBe(true);
    expect(contem(out, bytes(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 5))).toBe(true);
    expect(contem(out, bytes(0x1d, 0x28, 0x6b, 6, 0, 0x31, 0x50, 0x30, 65, 66, 67))).toBe(true);
    expect(contem(out, bytes(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 3))).toBe(true);
    expect(contem(out, bytes(0x1b, 0x64, 3))).toBe(true);
    expect(Array.from(out.slice(-4))).toEqual([0x1d, 0x56, 0x42, 0x00]);
    expect(Array.from(renderEscpos([{ t: 'cut' }]))).toEqual([0x1b, 0x40]);
  });

  it('colunas por tamanho de letra', () => {
    expect([largura(1, 32), largura('alto', 32), largura(2, 32)]).toEqual([32, 24, 16]);
  });

  it('QR grande usa os dois bytes de tamanho', () => {
    const out = renderEscpos([{ t: 'qr', data: 'x'.repeat(300) }]);
    expect(contem(out, bytes(0x1d, 0x28, 0x6b, 303 & 0xff, 303 >> 8, 0x31, 0x50))).toBe(true);
  });

  it('recusa bloco desconhecido', () => {
    expect(() => renderEscpos([{ t: 'x' }])).toThrow('desconhecido');
    expect(() => renderTexto([{ t: 'x' }])).toThrow('desconhecido');
  });

  it('renderiza a prévia em texto', () => {
    const txt = renderTexto([
      { t: 'text', text: 'AB', align: 'center', size: 2 },
      { t: 'text', text: 'oi', align: 'right' },
      { t: 'text', text: 'alto', align: 'center', size: 'alto' },
      { t: 'text', text: 'esq' },
      { t: 'pair', left: 'a', right: 'b' },
      { t: 'sep' },
      { t: 'sep', char: '=' },
      { t: 'qr', data: 'x' },
      { t: 'feed', n: 2 },
      { t: 'cut' },
    ], { colunas: 10 });
    expect(txt.split('\n')).toEqual(['   A B', '        oi', '   alto', 'esq', 'a        b', '----------', '==========', '   [QR]', '', '', '']);
    expect(renderTexto([{ t: 'text', text: 'x' }])).toBe('x');
  });

  it('codifica base64 igual ao Buffer', () => {
    for (const s of ['', 'a', 'ab', 'abc', 'abcd', 'Ficha Fácil ESC/POS \u0000ÿ']) {
      const b = Uint8Array.from(Buffer.from(s, 'latin1'));
      expect(toBase64(b)).toBe(Buffer.from(b).toString('base64'));
    }
  });
});

describe('layout', () => {
  const ficha = (extra = {}) => ({
    codigo: 'L2-027', quantidade: 1, valor_centavos: 2500, tem_canhoto: true, criada_em: AGORA,
    impressao: { itens: [{ nome: 'X-BURGER', codigo: 'XBUR', quantidade: 1 }], nome_cliente: 'maria', unica: false, operador: 'Ana' }, ...extra,
  });

  it('data com ano e hora no fuso do aparelho', () => {
    expect(dataHoraCurta(AGORA)).toBe('13/02/27 19:47');
    expect(horaCurta(AGORA)).toBe('19:47');
  });

  it('linha do caixa e operador cabe em 32 colunas', () => {
    expect(linhaCaixa(2, 'Ana')).toBe('Cx 2 - Ana');
    expect(linhaCaixa(12, 'Maria Aparecida dos Santos Pereira')).toBe('Cx 12 - Maria Aparecida dos Sant');
    expect(linhaCaixa(12, 'Maria Aparecida dos Santos Pereira')).toHaveLength(32);
    expect(linhaCaixa(2, null)).toBe('Cx 2');
    expect(linhaCaixa('1'.repeat(30), 'Ana')).toBe(`Cx ${'1'.repeat(30)}`);
  });

  it('ficha de preparo com um item, canhoto e QR assinado', () => {
    const b = blocosFicha(ficha(), catalogo.evento, { caixa: 2 });
    const txt = renderTexto(b);
    expect(txt).toContain('FESTA DEMO\n\n            X-BURGER\n\n          L 2 - 0 2 7');
    expect(txt).toContain('            R$ 25,00\n         13/02/27 19:47\n           Cx 2 - Ana\n');
    expect(txt).toContain('Cx 2 - Ana\n\n\n  - - - - - destaque - - - - -\n\n\nCANHOTO                   L2-027');
    expect(txt).toContain('X-BURGER                   MARIA');
    expect(txt).toContain('Aguarde ser chamado. 19:47');
    expect(txt).not.toContain('2a VIA');
    expect(txt).not.toContain('RETIRADA UNICA');
    const qr = b.find((x) => x.t === 'qr').data;
    expect(lerQr(qr, ['chave-atual'])).toEqual({ evento: 'DEMO', codigo: 'L2-027', itens: [{ codigo: 'XBUR', quantidade: 1 }] });
  });

  it('ficha única com vários itens lista cada um e resume no canhoto', () => {
    const f = ficha({
      quantidade: 3, valor_centavos: 7800,
      impressao: { itens: [{ nome: 'X-BURGER', codigo: 'XBUR', quantidade: 2 }, { nome: 'X-SALADA', codigo: 'XSAL', quantidade: 1 }], nome_cliente: null, unica: true, operador: null },
    });
    const b = blocosFicha(f, catalogo.evento, { caixa: 2 });
    const txt = renderTexto(b);
    expect(txt).toContain('          2x X-BURGER\n          1x X-SALADA\n\n');
    expect(txt).toContain('RETIRADA UNICA - todos os itens');
    expect(txt).toMatch(/3 itens +\n/);
    expect(txt).toContain('13/02/27 19:47\n');
    expect(txt).toContain('          Cx 2\n');
    expect(lerQr(b.find((x) => x.t === 'qr').data, ['chave-atual']).itens).toEqual([{ codigo: 'XBUR', quantidade: 2 }, { codigo: 'XSAL', quantidade: 1 }]);
  });

  it('ficha única de um item sem QR, segunda via e nome comprido na mesma fonte', () => {
    const f = ficha({ codigo: 'B2-114', quantidade: 3, valor_centavos: 3000, tem_canhoto: false, impressao: { itens: [{ nome: 'CERVEJA', codigo: 'CERV', quantidade: 3 }], nome_cliente: null, unica: true } });
    const b = blocosFicha(f, { ...catalogo.evento, qr_ativo: false }, { caixa: 2, segundaVia: true });
    const txt = renderTexto(b);
    expect(b.some((x) => x.t === 'qr')).toBe(false);
    expect(txt).toContain('*** 2a VIA ***');
    expect(txt).toContain('           3x CERVEJA');
    expect(txt).not.toContain('CANHOTO');
    const longo = blocosFicha(ficha({ impressao: { itens: [{ nome: 'REFRIGERANTE LATA 350ML', codigo: 'R', quantidade: 1 }], nome_cliente: null, unica: false } }), catalogo.evento, { caixa: 2 });
    expect(longo[2]).toMatchObject({ size: 'alto', align: 'center', bold: true });
    expect(renderTexto(longo)).toContain('    REFRIGERANTE LATA 350ML');
  });

  it('comprovante de fechamento mostra sobra, falta ou diferença zero', () => {
    const resumo = { vendas: 3, canceladas: 1, totalVendido: 9000, porForma: { dinheiro: 5000, pix: 4000, debito: 0, credito: 0 }, suprimentos: 0, sangrias: 2000, esperadoDinheiro: 13000 };
    const args = { evento: catalogo.evento, caixa: 2, operador: 'Ana', sessao: { aberta_em: AGORA, fechada_em: AGORA, abertura_centavos: 10000 }, resumo };
    const zero = renderTexto(blocosFechamento({ ...args, informado: 13000 }));
    expect(zero).toContain('FECHAMENTO DE CAIXA');
    expect(zero).toContain('Caixa 2 - Ana');
    expect(zero).toContain('13/02/27 19:47 a 13/02/27 19:47');
    expect(zero).toContain('-R$ 20,00');
    expect(zero).toMatch(/Diferenca +R\$ 0,00/);
    expect(renderTexto(blocosFechamento({ ...args, informado: 13500 }))).toMatch(/Sobra +R\$ 5,00/);
    expect(renderTexto(blocosFechamento({ ...args, informado: 12000 }))).toMatch(/Falta +R\$ 10,00/);
    expect(renderTexto(blocosFechamento({ ...args, evento: { ...args.evento, treino: true }, informado: 13000 }))).toContain('FECHAMENTO DE CAIXA - TREINO');
  });

  it('ficha do modo treino sai marcada em cima e embaixo', () => {
    const txt = renderTexto(blocosFicha(ficha(), { ...catalogo.evento, treino: true }, { caixa: 2 }));
    expect(txt).toContain('FESTA DEMO\n   *** TREINO - SEM VALOR ***\n\n            X-BURGER');
    expect(txt).toMatch(/FICHA DE TREINO\n-{32}/);
    expect(renderTexto(blocosFicha(ficha(), catalogo.evento, { caixa: 2 }))).not.toContain('TREINO');
  });

  it('página de teste com e sem evento', () => {
    expect(renderTexto(blocosTeste({ evento: catalogo.evento, caixa: 2 }))).toContain('FESTA DEMO - Caixa 2');
    expect(renderTexto(blocosTeste({}))).toContain(' - Caixa -');
  });
});
