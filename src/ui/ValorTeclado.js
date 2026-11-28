import { Text, View } from 'react-native';
import { digitosParaCentavos, formatBRL } from '../domain/money';
import { aplicarTecla, Teclado } from './componentes';
import { cores } from './tema';

/** Valor em reais digitado como numa maquininha: 1, 5, 0, 0 → R$ 15,00. */
export function ValorTeclado({ digitos, onChange, rotulo }) {
  return (
    <View style={{ gap: 12 }}>
      {rotulo ? <Text style={{ color: cores.suave, fontWeight: '600' }}>{rotulo}</Text> : null}
      <Text style={{ fontSize: 40, fontWeight: '800', textAlign: 'center', color: cores.texto, fontVariant: ['tabular-nums'] }}>
        {formatBRL(digitosParaCentavos(digitos))}
      </Text>
      <Teclado onTecla={(t) => onChange(aplicarTecla(digitos, t))} />
    </View>
  );
}
