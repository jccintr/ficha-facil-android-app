import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../state/app';
import { Botao, Janela, s } from '../ui/componentes';

/** Mostra na tela o que teria saído na impressora simulada. */
function ImpressaoSimulada() {
  const { simulacao, fecharSimulacao } = useApp();
  return (
    <Janela visivel={Boolean(simulacao)} titulo="Impressão simulada" aoFechar={fecharSimulacao}>
      <ScrollView style={{ maxHeight: 460, backgroundColor: '#FFFDF7', padding: 8, borderRadius: 8, marginBottom: 12 }}>
        <Text style={s.mono}>{simulacao}</Text>
      </ScrollView>
      <Botao titulo="Fechar" onPress={fecharSimulacao} />
    </Janela>
  );
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
        <ImpressaoSimulada />
      </AppProvider>
    </SafeAreaProvider>
  );
}
