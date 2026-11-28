import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { Aviso, Botao, Cartao, Tela } from '../ui/componentes';
import { cores, espaco } from '../ui/tema';

export default function Impressora() {
  const { impressora, impressoraCfg, configurarImpressora, imprimirTeste } = useApp();
  const [lista, setLista] = useState([]);
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  async function carregar() {
    setMsg(null);
    try {
      setLista(await impressora.listar());
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    }
  }

  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function teste() {
    setOcupado(true);
    try {
      await imprimirTeste();
      setMsg({ tipo: 'sucesso', texto: 'Página de teste enviada.' });
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Tela titulo="Impressora" voltar={() => router.back()}>
      {!impressora.temBluetooth ? (
        <Aviso tipo="aviso">Bluetooth indisponível nesta versão do app (Expo Go ou web). Só a impressora simulada funciona.</Aviso>
      ) : (
        <Text style={{ color: cores.suave }}>
          Pareie a impressora primeiro nas configurações de Bluetooth do Android (o PIN costuma ser 0000 ou 1234). Depois escolha ela aqui.
        </Text>
      )}
      {lista.map((p) => {
        const sel = p.address === impressoraCfg.endereco;
        return (
          <Pressable key={p.address} onPress={() => configurarImpressora({ endereco: p.address, nome: p.name })}>
            <Cartao style={sel ? { borderColor: cores.primaria, borderWidth: 2, backgroundColor: cores.selecionado } : null}>
              <Text style={{ fontWeight: '700', fontSize: 16, color: cores.texto }}>{sel ? '✓ ' : ''}{p.name}</Text>
              <Text style={{ color: cores.suave }}>{p.address}</Text>
            </Cartao>
          </Pressable>
        );
      })}
      <Botao titulo="Atualizar lista" variante="secundario" onPress={carregar} />
      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(3) }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: cores.texto }}>Cortar o papel entre as fichas</Text>
            <Text style={{ color: cores.suave }}>Só para impressoras com guilhotina. Sem ela, as fichas saem com uma linha para destacar.</Text>
          </View>
          <Switch value={impressoraCfg.cortar} onValueChange={(v) => configurarImpressora({ cortar: v })} />
        </View>
      </Cartao>
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      <Botao titulo="Imprimir página de teste" grande onPress={teste} carregando={ocupado} desabilitado={!impressoraCfg.endereco} />
    </Tela>
  );
}
