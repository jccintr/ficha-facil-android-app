import { alinhar, par, paraAscii, quebrar } from './texto.js';

/*
 * Layout de impressão descrito por blocos, renderizados em ESC/POS (para a impressora) ou em texto
 * (prévia na tela e impressora simulada):
 *   { t: 'text', text, align?: 'left'|'center'|'right', bold?: boolean, size?: 1|'alto'|2 }
 *     size 'alto' = altura dupla, largura normal e mais espaço entre as letras (meio-termo; até 24 colunas)
 *   { t: 'pair', left, right, bold? }
 *   { t: 'sep', char? }
 *   { t: 'qr', data, size? }          QR nativo da impressora (GS ( k), módulo 1–16
 *   { t: 'feed', n }
 *   { t: 'cut' }                       picote/corte (só se a impressora tiver guilhotina)
 */

const ESC = 0x1b;
const GS = 0x1d;
const ALIGN = { left: 0, center: 1, right: 2 };
const TAMANHO = { 1: 0x00, alto: 0x01, 2: 0x11 };
// espaço extra entre letras (pontos) no tamanho 'alto': a letra de altura dupla fica menos "apertada"
const ESPACO_ALTO = 4;
/** Colunas que cabem na linha em cada tamanho (fonte A: 12 pontos por letra em 384 pontos de largura). */
export const largura = (size, colunas) => (size === 2 ? Math.floor(colunas / 2) : size === 'alto' ? Math.floor((colunas * 12) / (12 + ESPACO_ALTO)) : colunas);

const ascii = (s) => Array.from(paraAscii(s), (c) => c.charCodeAt(0));

function qrBytes(data, size) {
  const d = ascii(data);
  const len = d.length + 3;
  return [
    GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00, // modelo 2
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, size, // tamanho do módulo
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31, // correção de erro M
    GS, 0x28, 0x6b, len & 0xff, (len >> 8) & 0xff, 0x31, 0x50, 0x30, ...d, // grava
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30, // imprime
  ];
}

/** Renderiza os blocos em bytes ESC/POS. */
export function renderEscpos(blocos, { colunas = 32, cortar = false } = {}) {
  const out = [ESC, 0x40]; // inicializa
  for (const b of blocos) {
    if (b.t === 'text') {
      const size = b.size ?? 1;
      out.push(ESC, 0x61, ALIGN[b.align ?? 'left'], ESC, 0x45, b.bold ? 1 : 0, GS, 0x21, TAMANHO[size], ESC, 0x20, size === 'alto' ? ESPACO_ALTO : 0);
      for (const linha of quebrar(paraAscii(b.text), largura(size, colunas))) out.push(...ascii(linha), 0x0a);
      out.push(GS, 0x21, 0x00, ESC, 0x20, 0, ESC, 0x45, 0);
    } else if (b.t === 'pair') {
      out.push(ESC, 0x61, 0, ESC, 0x45, b.bold ? 1 : 0, ...ascii(par(paraAscii(b.left), paraAscii(b.right), colunas)), 0x0a, ESC, 0x45, 0);
    } else if (b.t === 'sep') {
      out.push(ESC, 0x61, 0, ...ascii((b.char ?? '-').repeat(colunas)), 0x0a);
    } else if (b.t === 'qr') {
      out.push(ESC, 0x61, 1, ...qrBytes(b.data, b.size ?? 5), 0x0a);
    } else if (b.t === 'feed') {
      out.push(ESC, 0x64, b.n);
    } else if (b.t === 'cut') {
      if (cortar) out.push(GS, 0x56, 0x42, 0x00);
    } else {
      throw new Error(`Bloco de impressão desconhecido: ${b.t}`);
    }
  }
  return Uint8Array.from(out);
}

/** Renderiza os blocos como texto monoespaçado (o QR vira um marcador). */
export function renderTexto(blocos, { colunas = 32 } = {}) {
  const linhas = [];
  for (const b of blocos) {
    if (b.t === 'text') {
      const size = b.size ?? 1;
      for (const l of quebrar(paraAscii(b.text), largura(size, colunas))) {
        // fonte dupla: espaça as letras para simular a largura dobrada
        linhas.push(alinhar(size === 2 ? l.split('').join(' ') : l, colunas, b.align ?? 'left'));
      }
    } else if (b.t === 'pair') {
      linhas.push(par(paraAscii(b.left), paraAscii(b.right), colunas));
    } else if (b.t === 'sep') {
      linhas.push((b.char ?? '-').repeat(colunas));
    } else if (b.t === 'qr') {
      linhas.push(alinhar('[QR]', colunas, 'center'));
    } else if (b.t === 'feed') {
      for (let i = 0; i < b.n; i += 1) linhas.push('');
    } else if (b.t === 'cut') {
      linhas.push('');
    } else {
      throw new Error(`Bloco de impressão desconhecido: ${b.t}`);
    }
  }
  return linhas.join('\n');
}

/** Base64 sem depender de Buffer/btoa (o Hermes não tem Buffer). */
export function toBase64(bytes) {
  const tabela = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += tabela[a >> 2] + tabela[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : tabela[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : tabela[c & 63];
  }
  return out;
}
