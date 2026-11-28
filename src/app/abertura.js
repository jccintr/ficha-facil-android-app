import { useState } from 'react';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { digitosParaCentavos } from '../domain/money';
import { Aviso, Botao, Tela } from '../ui/componentes';
import { ValorTeclado } from '../ui/ValorTeclado';
import { protegida } from '../ui/protegida';

function Abertura() {
  const { operador, abrirCaixa, setOperador } = useApp();
  const [digitos, setDigitos] = useState('');
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  async function abrir() {
    setOcupado(true);
    try {
      await abrirCaixa(digitosParaCentavos(digitos));
      router.replace('/venda');
    } catch (err) {
      setErro(err.message);
      setOcupado(false);
    }
  }

  return (
    <Tela titulo="Abrir caixa" subtitulo={`Operador: ${operador.nome}`}>
      <ValorTeclado rotulo="Fundo de troco (dinheiro na gaveta)" digitos={digitos} onChange={setDigitos} />
      {erro ? <Aviso tipo="perigo">{erro}</Aviso> : null}
      <Botao titulo="Abrir caixa" grande onPress={abrir} carregando={ocupado} />
      <Botao titulo="Trocar operador" variante="secundario" onPress={() => { setOperador(null); router.replace('/'); }} />
    </Tela>
  );
}

export default protegida(Abertura, ['catalogo', 'operador']);
