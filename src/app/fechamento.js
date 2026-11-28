import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { digitosParaCentavos, formatBRL } from '../domain/money';
import { rotuloForma } from '../domain/pagamento';
import { Aviso, Botao, Cartao, Linha, Tela } from '../ui/componentes';
import { ValorTeclado } from '../ui/ValorTeclado';
import { cores } from '../ui/tema';
import { protegida } from '../ui/protegida';

/** Fechamento cego: o operador conta o dinheiro antes de ver o esperado. */
function Fechamento() {
  const { fecharCaixa, setOperador } = useApp();
  const [digitos, setDigitos] = useState('');
  const [resultado, setResultado] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  function confirmar() {
    const informado = digitosParaCentavos(digitos);
    Alert.alert('Fechar o caixa?', `Dinheiro contado: ${formatBRL(informado)}. Depois de fechar não dá para vender neste caixa.`, [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Fechar caixa',
        style: 'destructive',
        onPress: async () => {
          setOcupado(true);
          setResultado(await fecharCaixa(informado));
          setOcupado(false);
        },
      },
    ]);
  }

  if (resultado) {
    const { resumo, informado, erroImpressao } = resultado;
    const diferenca = informado - resumo.esperadoDinheiro;
    return (
      <Tela titulo="Caixa fechado">
        <Cartao>
          <Linha rotulo="Vendas" valor={String(resumo.vendas)} />
          <Linha rotulo="Canceladas" valor={String(resumo.canceladas)} />
          <Linha rotulo="Total vendido" valor={formatBRL(resumo.totalVendido)} forte />
        </Cartao>
        <Cartao>
          {Object.entries(resumo.porForma).map(([forma, valor]) => <Linha key={forma} rotulo={rotuloForma(forma)} valor={formatBRL(valor)} />)}
        </Cartao>
        <Cartao>
          <Linha rotulo="Esperado em dinheiro" valor={formatBRL(resumo.esperadoDinheiro)} />
          <Linha rotulo="Contado" valor={formatBRL(informado)} />
          <Linha rotulo={diferenca === 0 ? 'Diferença' : diferenca > 0 ? 'Sobra' : 'Falta'} valor={formatBRL(Math.abs(diferenca))} forte />
          {diferenca !== 0 ? <Text style={{ color: cores.perigo, marginTop: 6 }}>A diferença fica registrada para a conferência no backoffice.</Text> : null}
        </Cartao>
        {erroImpressao ? <Aviso tipo="aviso">Comprovante não impresso: {erroImpressao}</Aviso> : null}
        <Botao titulo="Concluir" grande onPress={() => { setOperador(null); router.replace('/'); }} />
      </Tela>
    );
  }

  return (
    <Tela titulo="Fechar caixa" voltar={() => router.back()}>
      <Aviso tipo="info">Conte o dinheiro da gaveta (incluindo o fundo de troco) e digite o total.</Aviso>
      <ValorTeclado rotulo="Dinheiro contado" digitos={digitos} onChange={setDigitos} />
      <Botao titulo="Fechar caixa" variante="perigo" grande onPress={confirmar} carregando={ocupado} />
    </Tela>
  );
}

export default protegida(Fechamento, ['catalogo']); // o resumo continua na tela depois que o caixa fecha
