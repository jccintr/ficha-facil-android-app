import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cores, espaco } from './tema';

/**
 * O app desenha por baixo da barra de status (edge-to-edge): a faixa de cima ganha a cor do cabeçalho (ou do fundo,
 * em tela sem cabeçalho) e a de baixo, a do fundo.
 */
export function Bordas({ topo = cores.superficie, fundo = cores.fundo, children }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: topo }} edges={['top']}>
      <SafeAreaView style={{ flex: 1, backgroundColor: fundo }} edges={['bottom']}>
        {children}
      </SafeAreaView>
    </SafeAreaView>
  );
}

export function Tela({ titulo, subtitulo, direita, children, rolar = true, voltar }) {
  const Corpo = rolar ? ScrollView : View;
  const temCabecalho = Boolean(titulo || voltar);
  return (
    <Bordas topo={temCabecalho ? cores.superficie : cores.fundo}>
      {temCabecalho && (
        <View style={s.cabecalho}>
          {voltar && (
            <Pressable onPress={voltar} hitSlop={12} style={s.voltar} accessibilityLabel="Voltar">
              <Text style={s.voltarTexto}>‹</Text>
            </Pressable>
          )}
          <View style={{ flex: 1 }}>
            <Text style={s.titulo} numberOfLines={1}>{titulo}</Text>
            {subtitulo ? <Text style={s.subtitulo} numberOfLines={1}>{subtitulo}</Text> : null}
          </View>
          {direita}
        </View>
      )}
      <Corpo style={{ flex: 1 }} contentContainerStyle={rolar ? s.conteudo : undefined} keyboardShouldPersistTaps="handled">
        {children}
      </Corpo>
    </Bordas>
  );
}

const VARIANTES = {
  primario: { bg: cores.primaria, fg: cores.primariaTexto },
  secundario: { bg: cores.superficie, fg: cores.texto, borda: cores.borda },
  perigo: { bg: cores.perigo, fg: '#fff' },
  sucesso: { bg: cores.sucesso, fg: '#fff' },
  escuro: { bg: cores.secundaria, fg: '#fff' },
};

export function Botao({ titulo, onPress, variante = 'primario', desabilitado, carregando, grande, style, children }) {
  const v = VARIANTES[variante];
  const off = desabilitado || carregando;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        s.botao,
        grande && s.botaoGrande,
        { backgroundColor: v.bg, borderColor: v.borda ?? v.bg, opacity: off ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
    >
      {carregando ? <ActivityIndicator color={v.fg} /> : children ?? <Text style={[s.botaoTexto, grande && s.botaoTextoGrande, { color: v.fg }]}>{titulo}</Text>}
    </Pressable>
  );
}

export function Campo({ rotulo, ...props }) {
  return (
    <View style={{ marginBottom: espaco(3) }}>
      {rotulo ? <Text style={s.rotulo}>{rotulo}</Text> : null}
      <TextInput placeholderTextColor={cores.suave} style={s.campo} {...props} />
    </View>
  );
}

export function Cartao({ children, style }) {
  return <View style={[s.cartao, style]}>{children}</View>;
}

export function Aviso({ tipo = 'info', children }) {
  const cor = { info: cores.info, aviso: cores.aviso, perigo: cores.perigo, sucesso: cores.sucesso }[tipo];
  return (
    <View style={[s.aviso, { borderColor: cor, backgroundColor: `${cor}14` }]}>
      <Text style={{ color: cor, fontWeight: '600' }}>{children}</Text>
    </View>
  );
}

export function Linha({ rotulo, valor, forte }) {
  return (
    <View style={s.linha}>
      <Text style={[s.linhaRotulo, forte && s.forte]}>{rotulo}</Text>
      <Text style={[s.linhaValor, forte && s.forte]}>{valor}</Text>
    </View>
  );
}

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];

/** Teclado numérico grande (PIN e valores). */
export function Teclado({ onTecla }) {
  return (
    <View style={s.teclado}>
      {TECLAS.map((t) => (
        <Pressable key={t} onPress={() => onTecla(t)} style={({ pressed }) => [s.tecla, pressed && { backgroundColor: cores.selecionado }]}>
          <Text style={s.teclaTexto}>{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Aplica uma tecla do Teclado a uma string de dígitos. */
export function aplicarTecla(atual, tecla, max = 9) {
  if (tecla === 'C') return '';
  if (tecla === '⌫') return atual.slice(0, -1);
  return (atual + tecla).slice(0, max);
}

export function Carregando({ texto }) {
  return (
    <View style={s.centro}>
      <ActivityIndicator size="large" color={cores.primaria} />
      {texto ? <Text style={{ marginTop: espaco(3), color: cores.suave }}>{texto}</Text> : null}
    </View>
  );
}

export function Janela({ visivel, titulo, children, aoFechar }) {
  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={aoFechar}>
      <View style={s.modalFundo}>
        <View style={s.modal}>
          {titulo ? <Text style={[s.titulo, { marginBottom: espaco(3) }]}>{titulo}</Text> : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

export const s = StyleSheet.create({
  cabecalho: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: espaco(4), paddingVertical: espaco(3), backgroundColor: cores.superficie, borderBottomWidth: 1, borderColor: cores.borda, gap: espaco(3) },
  voltar: { paddingRight: espaco(1) },
  voltarTexto: { fontSize: 34, lineHeight: 34, color: cores.texto },
  titulo: { fontSize: 20, fontWeight: '700', color: cores.texto },
  subtitulo: { fontSize: 13, color: cores.suave, marginTop: 2 },
  conteudo: { padding: espaco(4), gap: espaco(3) },
  botao: { minHeight: 48, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco(4) },
  botaoGrande: { minHeight: 60 },
  botaoTexto: { fontSize: 16, fontWeight: '700' },
  botaoTextoGrande: { fontSize: 19 },
  rotulo: { fontSize: 13, fontWeight: '600', color: cores.suave, marginBottom: espaco(1) },
  campo: { minHeight: 48, borderWidth: 1, borderColor: cores.borda, borderRadius: 10, paddingHorizontal: espaco(3), fontSize: 16, backgroundColor: cores.superficie, color: cores.texto },
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, borderWidth: 1, borderColor: cores.borda, padding: espaco(4) },
  aviso: { borderWidth: 1, borderRadius: 10, padding: espaco(3) },
  linha: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: espaco(1) },
  linhaRotulo: { color: cores.suave, fontSize: 15 },
  linhaValor: { color: cores.texto, fontSize: 15, fontVariant: ['tabular-nums'] },
  forte: { fontWeight: '800', color: cores.texto, fontSize: 17 },
  teclado: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  tecla: { width: '31.5%', height: 60, borderRadius: 10, backgroundColor: cores.superficie, borderWidth: 1, borderColor: cores.borda, alignItems: 'center', justifyContent: 'center' },
  teclaTexto: { fontSize: 24, fontWeight: '600', color: cores.texto },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: espaco(6) },
  modalFundo: { flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: espaco(5) },
  modal: { backgroundColor: cores.superficie, borderRadius: 14, padding: espaco(5), maxHeight: '90%' },
  mono: { fontFamily: 'monospace', fontSize: 12, color: cores.texto },
});
