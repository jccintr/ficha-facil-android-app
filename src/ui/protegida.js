import { useApp } from '../state/app';

/**
 * Tela que depende do aparelho pareado (e, conforme o caso, do operador ou do caixa aberto).
 * As telas continuam montadas por baixo na pilha de navegação: ao desparear ou trocar de operador, o estado zera
 * antes da navegação terminar, e a tela não pode tentar ler o que sumiu. Sem o que precisa, não desenha nada.
 */
export function protegida(Tela, precisa = ['catalogo']) {
  function Protegida(props) {
    const app = useApp();
    if (precisa.some((k) => !app[k])) return null;
    return <Tela {...props} />;
  }
  Protegida.displayName = `Protegida(${Tela.name})`;
  return Protegida;
}
