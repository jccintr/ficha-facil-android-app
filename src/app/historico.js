import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../state/app';
import { Aviso, Botao, Cartao, Tela } from '../ui/componentes';
import { cores, espaco } from '../ui/tema';
import { protegida } from '../ui/protegida';

const COR = { valida: cores.sucesso, recusada: cores.perigo, aviso: '#B07D00' };
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR');

/** Últimas leituras do balcão: entregues e recusadas, da mais nova para a mais antiga. */
function Historico() {
  const { balcao, listarBaixas } = useApp();
  const [lista, setLista] = useState(null);
  const [filtro, setFiltro] = useState('todas');

  useFocusEffect(useCallback(() => {
    listarBaixas().then(setLista).catch(() => setLista([]));
  }, [listarBaixas]));

  const visiveis = (lista ?? []).filter((b) => filtro === 'todas' || (filtro === 'recusadas' ? b.resultado !== 'valida' : b.resultado === 'valida'));

  return (
    <Tela titulo="Histórico do balcão" subtitulo={`${balcao.entregues} entregues · ${balcao.recusadas} recusadas`} voltar={() => router.back()}>
      <View style={{ flexDirection: 'row', gap: espaco(2) }}>
        {[['todas', 'Todas'], ['entregues', 'Entregues'], ['recusadas', 'Recusadas']].map(([k, rotulo]) => (
          <Botao key={k} titulo={rotulo} variante={filtro === k ? 'escuro' : 'secundario'} style={{ flex: 1 }} onPress={() => setFiltro(k)} />
        ))}
      </View>
      {lista && visiveis.length === 0 ? <Aviso tipo="info">Nenhuma leitura {filtro === 'todas' ? 'ainda' : 'aqui'}.</Aviso> : null}
      {visiveis.map((b) => (
        <Cartao key={b.id} style={{ borderLeftWidth: 6, borderLeftColor: COR[b.resultado], gap: espaco(1) }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espaco(2) }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: cores.texto, fontFamily: 'monospace' }}>{b.codigo ?? 'sem código'}</Text>
            <Text style={{ color: cores.suave, fontVariant: ['tabular-nums'] }}>{hora(b.em)}</Text>
          </View>
          <Text style={{ fontWeight: '700', color: COR[b.resultado] }}>{b.titulo}</Text>
          {b.itens.length ? <Text style={{ color: cores.texto }}>{b.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(', ')}</Text> : null}
          {b.anterior ? <Text style={{ color: cores.suave }}>Já entregue às {hora(b.anterior.baixada_em)}{b.anterior.onde ? ` (${b.anterior.onde})` : ''}</Text> : null}
          {b.detalhe ? <Text style={{ color: cores.suave }}>{b.detalhe}</Text> : null}
        </Cartao>
      ))}
    </Tela>
  );
}

export default protegida(Historico, ['catalogo']);
