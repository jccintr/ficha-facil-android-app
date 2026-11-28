import { renderEscpos, renderTexto, toBase64 } from './escpos.js';

export const SIMULADA = { name: 'Impressora simulada (mostra na tela)', address: 'SIMULADA' };

/**
 * Impressora do caixa. Com o módulo nativo (development build no Android) imprime via Bluetooth;
 * sem ele (Expo Go, web) ou com a impressora "SIMULADA", entrega o texto para `aoSimular`.
 *
 * @param {object} deps
 * @param {object|null} deps.nativo      módulo BtPrinter ou null
 * @param {() => Promise<boolean>} deps.pedirPermissao  pede BLUETOOTH_CONNECT (Android 12+)
 * @param {(texto: string) => void} deps.aoSimular
 * @param {{ colunas?: number, cortar?: boolean }} [deps.opcoes]
 */
export function criarImpressora({ nativo, pedirPermissao, aoSimular, opcoes = {} }) {
  async function garantirPermissao() {
    if (await nativo.hasPermission()) return;
    if (!(await pedirPermissao())) throw new Error('Permissão de Bluetooth negada. Libere em Configurações > Apps > Ficha Fácil.');
  }

  return {
    temBluetooth: Boolean(nativo),

    /** Impressoras pareadas no Android (mais a simulada, sempre disponível). */
    async listar() {
      if (!nativo) return [SIMULADA];
      await garantirPermissao();
      if (!(await nativo.isEnabled())) throw new Error('Ligue o Bluetooth do aparelho.');
      return [...(await nativo.listBonded()), SIMULADA];
    },

    /**
     * Imprime uma lista de documentos (cada um é uma lista de blocos), na ordem.
     * `aoProgresso(i, total)` é chamado depois de cada documento.
     */
    async imprimir(endereco, documentos, aoProgresso = () => {}) {
      if (!endereco) throw new Error('Escolha uma impressora no menu.');
      if (!nativo || endereco === SIMULADA.address) {
        aoSimular(documentos.map((d) => renderTexto(d, opcoes)).join('\n'));
        documentos.forEach((_, i) => aoProgresso(i + 1, documentos.length));
        return;
      }
      await garantirPermissao();
      await nativo.connect(endereco);
      for (const [i, doc] of documentos.entries()) {
        await nativo.write(toBase64(renderEscpos(doc, opcoes)));
        aoProgresso(i + 1, documentos.length);
      }
    },

    async desconectar() {
      if (nativo) await nativo.disconnect();
    },
  };
}
