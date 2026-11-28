import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

/** Assinatura do QR: HMAC-SHA256 do conteúdo, 12 primeiros caracteres hexadecimais (mesma regra da API). */
export const assinar = (conteudo, chave) => bytesToHex(hmac(sha256, utf8ToBytes(chave), utf8ToBytes(conteudo))).slice(0, 12);

/**
 * Conteúdo do QR (mesma regra da API): FF2|evento|codigo|ITEM:QTD,ITEM:QTD|assinatura
 * O balcão mostra os itens da ficha sem precisar de internet.
 */
export function montarQr({ evento, codigo, itens }, chave) {
  const conteudo = ['FF2', evento, codigo, itens.map((i) => `${i.codigo}:${i.quantidade}`).join(',')].join('|');
  return `${conteudo}|${assinar(conteudo, chave)}`;
}

const ITENS_RE = /^[A-Z0-9]{1,8}:[1-9]\d*(,[A-Z0-9]{1,8}:[1-9]\d*)*$/;

/** Valida um QR com qualquer uma das chaves do evento. Devolve { evento, codigo, itens } ou null. */
export function lerQr(qr, chaves) {
  const partes = String(qr).split('|');
  if (partes.length !== 5 || partes[0] !== 'FF2' || !ITENS_RE.test(partes[3])) return null;
  const conteudo = partes.slice(0, 4).join('|');
  if (!chaves.some((c) => assinar(conteudo, c) === partes[4])) return null;
  const itens = partes[3].split(',').map((p) => {
    const [codigo, quantidade] = p.split(':');
    return { codigo, quantidade: Number(quantidade) };
  });
  return { evento: partes[1], codigo: partes[2], itens };
}
