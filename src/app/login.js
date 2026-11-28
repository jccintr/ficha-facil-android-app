import { router } from 'expo-router';
import { useApp } from '../state/app';
import { Aviso, Botao, Tela } from '../ui/componentes';
import { PinOperador } from '../ui/PinOperador';
import { protegida } from '../ui/protegida';

function Login() {
  const { catalogo, setOperador, sync } = useApp();
  const balcao = catalogo.aparelho.modo === 'balcao';
  return (
    <Tela titulo={catalogo.evento.nome} subtitulo={`${catalogo.aparelho.nome} · nº ${catalogo.aparelho.numero}`}>
      {sync.revogado ? <Aviso tipo="perigo">{sync.mensagem}</Aviso> : null}
      {catalogo.evento.status !== 'ativo' && !balcao ? <Aviso tipo="aviso">Evento {catalogo.evento.status}: as vendas estão bloqueadas.</Aviso> : null}
      <PinOperador
        titulo={balcao ? 'Quem está no balcão?' : 'Quem está no caixa?'}
        operadores={catalogo.operadores}
        aoConfirmar={(op) => {
          setOperador(op);
          router.replace('/');
        }}
      />
      <Botao titulo="Configurações e sincronização" variante="secundario" onPress={() => router.push('/sincronizacao')} />
    </Tela>
  );
}

export default protegida(Login, ['catalogo']);
