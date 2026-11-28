import { Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { cores } from './tema';

/** Indicador de sincronização no cabeçalho: verde em dia, laranja com pendências, vermelho com erro/offline. */
export function SyncBadge() {
  const { sync } = useApp();
  const problema = sync.erros > 0 || sync.online === false || sync.revogado;
  const cor = problema ? cores.perigo : sync.pendentes > 0 ? cores.aviso : cores.sucesso;
  const texto = sync.revogado ? 'revogado' : sync.online === false ? `offline · ${sync.pendentes}` : sync.pendentes > 0 ? `${sync.pendentes} na fila` : 'em dia';
  return (
    <Pressable onPress={() => router.push('/sincronizacao')} hitSlop={8}
      style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: `${cor}1A`, borderWidth: 1, borderColor: cor }}>
      <Text style={{ color: cor, fontWeight: '700', fontSize: 12 }}>● {texto}</Text>
    </Pressable>
  );
}
