const MAPA = {
  á: 'a', à: 'a', â: 'a', ã: 'a', ä: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e', í: 'i', ì: 'i', î: 'i', ï: 'i',
  ó: 'o', ò: 'o', ô: 'o', õ: 'o', ö: 'o', ú: 'u', ù: 'u', û: 'u', ü: 'u', ç: 'c', ñ: 'n',
  Á: 'A', À: 'A', Â: 'A', Ã: 'A', Ä: 'A', É: 'E', È: 'E', Ê: 'E', Ë: 'E', Í: 'I', Ì: 'I', Î: 'I', Ï: 'I',
  Ó: 'O', Ò: 'O', Ô: 'O', Õ: 'O', Ö: 'O', Ú: 'U', Ù: 'U', Û: 'U', Ü: 'U', Ç: 'C', Ñ: 'N',
  '·': '-', '—': '-', '–': '-', '‘': "'", '’': "'", '“': '"', '”': '"', 'º': 'o', 'ª': 'a', '…': '...',
};

/**
 * Converte para ASCII puro. As impressoras térmicas baratas variam muito na tabela de caracteres;
 * sem acento a ficha sai igual em qualquer uma.
 */
export function paraAscii(texto) {
  let out = '';
  for (const ch of String(texto)) {
    const code = ch.codePointAt(0);
    if (code >= 32 && code < 127) out += ch;
    else out += MAPA[ch] ?? '?';
  }
  return out;
}

/** Quebra o texto em linhas de no máximo `largura` caracteres, por palavra quando possível. */
export function quebrar(texto, largura) {
  const linhas = [];
  for (const paragrafo of String(texto).split('\n')) {
    let atual = '';
    for (const palavra of paragrafo.split(' ')) {
      let p = palavra;
      while (p.length > largura) {
        if (atual) { linhas.push(atual); atual = ''; }
        linhas.push(p.slice(0, largura));
        p = p.slice(largura);
      }
      if (!atual) atual = p;
      else if (atual.length + 1 + p.length <= largura) atual += ` ${p}`;
      else { linhas.push(atual); atual = p; }
    }
    linhas.push(atual);
  }
  return linhas;
}

export function alinhar(linha, largura, align) {
  const sobra = Math.max(0, largura - linha.length);
  if (align === 'center') return ' '.repeat(Math.floor(sobra / 2)) + linha;
  if (align === 'right') return ' '.repeat(sobra) + linha;
  return linha;
}

/** Texto à esquerda e à direita na mesma linha; corta a esquerda se não couber. */
export function par(esquerda, direita, largura) {
  const espaco = largura - direita.length - 1;
  const e = esquerda.length > espaco ? esquerda.slice(0, Math.max(0, espaco)) : esquerda;
  return e + ' '.repeat(Math.max(1, largura - e.length - direita.length)) + direita;
}
