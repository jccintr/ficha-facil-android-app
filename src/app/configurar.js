import { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { criarApi } from '../data/api';
import { API_URL, SEM_SERVIDOR } from '../lib/servidor';
import { Aviso, Botao, Campo, Cartao, Linha, Tela } from '../ui/componentes';
import { cores } from '../ui/tema';

export default function Configurar() {
  const { parear, config } = useApp();
  const [codigo, setCodigo] = useState('');
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  async function testar() {
    setOcupado(true);
    try {
      await criarApi({ baseUrl: API_URL }).health();
      setMsg({ tipo: 'sucesso', texto: 'Servidor encontrado.' });
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    } finally {
      setOcupado(false);
    }
  }

  async function enviar() {
    setOcupado(true);
    setMsg(null);
    try {
      await parear(codigo);
      router.replace('/');
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Tela titulo="Ficha Fácil" subtitulo="Configurar este aparelho">
      {API_URL ? (
        <Cartao>
          <Linha rotulo="Servidor" valor={API_URL} />
          <Botao titulo="Testar conexão" variante="secundario" onPress={testar} carregando={ocupado} style={{ marginTop: 8 }} />
        </Cartao>
      ) : <Aviso tipo="perigo">{SEM_SERVIDOR}</Aviso>}
      <Cartao>
        <Campo rotulo="Código de pareamento (6 dígitos)" value={codigo} onChangeText={(t) => setCodigo(t.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad" maxLength={6} style={{ fontSize: 28, letterSpacing: 8, textAlign: 'center', minHeight: 60, borderWidth: 1, borderColor: cores.borda, borderRadius: 10, backgroundColor: '#fff' }} />
        <Text style={{ color: cores.suave, marginBottom: 12 }}>
          Gere o código no painel, no evento, em Caixas e balcões. Ele vale por 10 minutos.
        </Text>
        <Botao titulo="Parear aparelho" grande onPress={enviar} desabilitado={codigo.length !== 6 || !API_URL} carregando={ocupado} />
      </Cartao>
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      {config ? <Aviso tipo="aviso">Parear de novo apaga as vendas guardadas neste aparelho. Sincronize antes.</Aviso> : null}
    </Tela>
  );
}
