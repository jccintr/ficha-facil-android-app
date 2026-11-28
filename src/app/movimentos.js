import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { digitosParaCentavos, formatBRL } from '../domain/money';
import { Aviso, Botao, Campo, Tela } from '../ui/componentes';
import { ValorTeclado } from '../ui/ValorTeclado';
import { espaco } from '../ui/tema';
import { protegida } from '../ui/protegida';

function Movimentos() {
  const { movimentar } = useApp();
  const [tipo, setTipo] = useState('sangria');
  const [digitos, setDigitos] = useState('');
  const [obs, setObs] = useState('');
  const [msg, setMsg] = useState(null);

  async function registrar() {
    const valor = digitosParaCentavos(digitos);
    try {
      await movimentar(tipo, valor, obs.trim());
      setMsg({ tipo: 'sucesso', texto: `${tipo === 'sangria' ? 'Sangria' : 'Suprimento'} de ${formatBRL(valor)} registrado.` });
      setDigitos('');
      setObs('');
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    }
  }

  return (
    <Tela titulo="Sangria e suprimento" voltar={() => router.back()}>
      <View style={{ flexDirection: 'row', gap: espaco(2) }}>
        <Botao titulo="Sangria (retirar)" variante={tipo === 'sangria' ? 'escuro' : 'secundario'} style={{ flex: 1 }} onPress={() => setTipo('sangria')} />
        <Botao titulo="Suprimento (reforço)" variante={tipo === 'suprimento' ? 'escuro' : 'secundario'} style={{ flex: 1 }} onPress={() => setTipo('suprimento')} />
      </View>
      <ValorTeclado digitos={digitos} onChange={setDigitos} />
      <Campo rotulo="Observação" value={obs} onChangeText={setObs} maxLength={200} placeholder="Ex.: levado ao cofre" />
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      <Botao titulo="Registrar" grande onPress={registrar} desabilitado={!digitosParaCentavos(digitos)} />
    </Tela>
  );
}

export default protegida(Movimentos, ['catalogo', 'operador', 'sessao']);
