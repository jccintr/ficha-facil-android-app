import { router } from 'expo-router';
import { useApp } from '../state/app';
import { Botao, Tela } from '../ui/componentes';
import { protegida } from '../ui/protegida';

function Menu() {
  const { operador, setOperador, catalogo } = useApp();
  return (
    <Tela titulo="Menu" subtitulo={`${catalogo.aparelho.nome} · ${operador.nome}`} voltar={() => router.back()}>
      <Botao titulo="Últimas vendas (reimprimir / cancelar)" variante="secundario" grande onPress={() => router.push('/vendas')} />
      <Botao titulo="Sangria e suprimento" variante="secundario" grande onPress={() => router.push('/movimentos')} />
      <Botao titulo="Impressora" variante="secundario" grande onPress={() => router.push('/impressora')} />
      <Botao titulo="Sincronização" variante="secundario" grande onPress={() => router.push('/sincronizacao')} />
      <Botao titulo="Trocar operador" variante="secundario" grande onPress={() => { setOperador(null); router.replace('/'); }} />
      <Botao titulo="Fechar caixa" variante="perigo" grande onPress={() => router.push('/fechamento')} />
    </Tela>
  );
}

export default protegida(Menu, ['catalogo', 'operador']);
