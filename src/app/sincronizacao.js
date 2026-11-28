import { useCallback, useRef, useState } from 'react';
import { Alert, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../state/app';
import { Aviso, Botao, Cartao, Linha, Tela } from '../ui/componentes';
import { cores } from '../ui/tema';
import { API_URL } from '../lib/servidor';

const quando = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR') : 'nunca');

export default function Sincronizacao() {
  const { catalogo, sync, sincronizarAgora, listarErros, tentarErrosDeNovo, desparear } = useApp();
  const [erros, setErros] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const listarRef = useRef(listarErros);
  listarRef.current = listarErros;

  const carregar = useCallback(() => { listarRef.current().then(setErros); }, []);
  useFocusEffect(carregar);

  async function agora(fn) {
    setOcupado(true);
    await fn();
    carregar();
    setOcupado(false);
  }

  function confirmarDesparear() {
    const aviso = sync.pendentes + sync.erros > 0
      ? `Há ${sync.pendentes + sync.erros} registro(s) que ainda não chegaram ao servidor e serão PERDIDOS.`
      : 'Os dados locais deste aparelho serão apagados.';
    Alert.alert('Desparear o aparelho?', aviso, [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Desparear', style: 'destructive', onPress: async () => { await desparear(); router.replace('/'); } },
    ]);
  }

  return (
    <Tela titulo="Sincronização" voltar={router.canGoBack() ? () => router.back() : undefined}>
      {sync.mensagem ? <Aviso tipo={sync.revogado ? 'perigo' : 'aviso'}>{sync.mensagem}</Aviso> : null}
      <Cartao>
        <Linha rotulo="Servidor" valor={sync.online === false ? 'sem conexão' : sync.online ? 'conectado' : '—'} />
        <Linha rotulo="Última sincronização" valor={quando(sync.ultima)} />
        <Linha rotulo="Na fila para enviar" valor={String(sync.pendentes)} forte />
        <Linha rotulo="Recusados pelo servidor" valor={String(sync.erros)} />
      </Cartao>
      <Botao titulo="Sincronizar agora" grande onPress={() => agora(sincronizarAgora)} carregando={ocupado} />

      {erros.length ? (
        <Cartao>
          <Text style={{ fontWeight: '700', color: cores.perigo, marginBottom: 6 }}>Registros recusados</Text>
          {erros.map((e) => (
            <Text key={e.seq} style={{ color: cores.texto, marginBottom: 4 }}>• {e.tipo}: {e.erro}</Text>
          ))}
          <Botao titulo="Tentar enviar de novo" variante="secundario" onPress={() => agora(tentarErrosDeNovo)} style={{ marginTop: 8 }} />
        </Cartao>
      ) : null}

      <Cartao>
        <Linha rotulo="Evento" valor={catalogo?.evento.nome ?? '—'} />
        <Linha rotulo="Situação do evento" valor={catalogo?.evento.status ?? '—'} />
        <Linha rotulo="Aparelho" valor={catalogo ? `${catalogo.aparelho.nome} (nº ${catalogo.aparelho.numero})` : '—'} />
        <Linha rotulo="Servidor" valor={API_URL || '—'} />
      </Cartao>
      <Botao titulo="Impressora" variante="secundario" onPress={() => router.push('/impressora')} />
      <Botao titulo="Desparear este aparelho" variante="perigo" onPress={confirmarDesparear} />
    </Tela>
  );
}
