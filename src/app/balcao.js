import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useKeepAwake } from 'expo-keep-awake';
import { useApp } from '../state/app';
import { Aviso, Botao, Campo, Janela } from '../ui/componentes';
import { SyncBadge } from '../ui/SyncBadge';
import { cores, espaco } from '../ui/tema';
import { protegida } from '../ui/protegida';

// quanto tempo o resultado fica na tela (um toque fecha antes)
const TEMPO_MS = { valida: 3500, recusada: 6000, aviso: 6000 };
// a mesma ficha parada na frente da câmera não é lida de novo neste intervalo
const REPETIDA_MS = 8000;

const VISUAL = {
  valida: { fundo: cores.sucesso, texto: '#FFFFFF', icone: '✓' },
  recusada: { fundo: cores.perigo, texto: '#FFFFFF', icone: '✕' },
  aviso: { fundo: '#F5B000', texto: '#1F1B16', icone: '!' },
};

const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function vibrar(resultado) {
  if (resultado === 'valida') Vibration.vibrate(90);
  else Vibration.vibrate([0, 260, 120, 260]);
}

/** Resultado da leitura ocupando a tela inteira: cor, ícone, o que entregar e o código. */
export function Resultado({ r, aoFechar }) {
  const v = VISUAL[r.resultado];
  useEffect(() => {
    const t = setTimeout(aoFechar, TEMPO_MS[r.resultado]);
    return () => clearTimeout(t);
  }, [r, aoFechar]);
  const anterior = r.anterior ? `Entregue às ${hora(r.anterior.baixada_em)}${r.anterior.onde ? ` ${r.anterior.onde === 'neste balcão' ? 'neste balcão' : `no ${r.anterior.onde}`}` : ''}.` : null;
  return (
    <Pressable onPress={aoFechar} style={[StyleSheet.absoluteFill, est.resultado, { backgroundColor: v.fundo }]} accessibilityRole="button" accessibilityLabel={`${r.titulo}. Toque para ler a próxima`}>
      <Text style={[est.icone, { color: v.texto, borderColor: v.texto }]}>{v.icone}</Text>
      <Text style={[est.tituloResultado, { color: v.texto }]}>{r.titulo}</Text>
      {r.itens.length > 0 && (
        <View style={est.itens}>
          {r.itens.map((i) => (
            <Text key={i.codigo} style={[est.item, { color: v.texto }]} numberOfLines={2}>
              <Text style={est.qtd}>{i.quantidade}×</Text> {i.nome}
            </Text>
          ))}
        </View>
      )}
      {r.codigo ? <Text style={[est.codigo, { color: v.texto }]}>{r.codigo}{r.setor ? `  ·  ${r.setor}` : ''}</Text> : null}
      {anterior || r.detalhe ? <Text style={[est.detalhe, { color: v.texto }]}>{anterior ?? r.detalhe}</Text> : null}
      <Text style={[est.dica, { color: v.texto }]}>Toque para ler a próxima</Text>
    </Pressable>
  );
}

function Permissao({ permissao, pedir }) {
  if (!permissao) return null;
  return (
    <View style={est.semCamera}>
      <Text style={est.semCameraTitulo}>O balcão precisa da câmera</Text>
      <Text style={est.semCameraTexto}>É com ela que o app lê o QR das fichas. Nada é gravado: a câmera só procura o código.</Text>
      {permissao.canAskAgain
        ? <Botao titulo="Permitir a câmera" grande onPress={pedir} />
        : <Botao titulo="Abrir as configurações do Android" grande onPress={() => Linking.openSettings()} />}
      <Text style={est.semCameraTexto}>Sem câmera, use “Digitar código”.</Text>
    </View>
  );
}

function Balcao() {
  useKeepAwake();
  const { catalogo, operador, setOperador, balcao, lerFicha } = useApp();
  const [permissao, pedirPermissao] = useCameraPermissions();
  const [focada, setFocada] = useState(true);
  const [resultado, setResultado] = useState(null);
  const [digitando, setDigitando] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [lanterna, setLanterna] = useState(false);
  const [erro, setErro] = useState(null);
  const ocupado = useRef(false);
  const ultima = useRef({ texto: null, em: 0 });

  useFocusEffect(useCallback(() => {
    setFocada(true);
    return () => setFocada(false);
  }, []));

  async function processar(entrada) {
    if (ocupado.current) return;
    ocupado.current = true;
    try {
      const r = await lerFicha(entrada);
      vibrar(r.resultado);
      setResultado(r);
      setErro(null);
    } catch (err) {
      setErro(`Não deu para gravar a leitura: ${err.message}`);
    } finally {
      ocupado.current = false;
    }
  }

  function aoLer({ data }) {
    const agora = Date.now();
    if (data === ultima.current.texto && agora - ultima.current.em < REPETIDA_MS) return;
    ultima.current = { texto: data, em: agora };
    processar({ qr: data });
  }

  const fechar = useCallback(() => {
    setResultado(null);
    ultima.current = { ...ultima.current, em: Date.now() }; // conta o intervalo a partir de quando o resultado some
  }, []);

  async function confirmarDigitado() {
    const texto = codigo;
    setDigitando(false);
    setCodigo('');
    await processar({ digitado: texto });
  }

  const atendidos = catalogo.setores.filter((s) => (catalogo.aparelho.setores ?? []).includes(s.id)).map((s) => s.nome);
  const lendo = focada && !resultado && !digitando;
  const podeUsarCamera = permissao?.granted;

  return (
    <SafeAreaView style={est.tela} edges={['top', 'bottom']}>
      <View style={est.topo}>
        <View style={{ flex: 1 }}>
          <Text style={est.topoTitulo} numberOfLines={1}>{catalogo.aparelho.nome}</Text>
          <Text style={est.topoSub} numberOfLines={1}>{`${atendidos.length ? atendidos.join(' · ') : 'Todos os setores'}  ·  ${operador.nome}`}</Text>
        </View>
        <SyncBadge />
      </View>

      {catalogo.evento.status === 'rascunho' ? <View style={est.faixa}><Aviso tipo="aviso">Evento em preparação: as fichas ainda não estão à venda.</Aviso></View> : null}
      {erro ? <View style={est.faixa}><Aviso tipo="perigo">{erro}</Aviso></View> : null}

      <View style={est.visor}>
        {podeUsarCamera ? (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={lanterna}
              active={focada}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={lendo ? aoLer : undefined}
            />
            <View pointerEvents="none" style={est.mira}>
              <View style={est.quadro} />
              <Text style={est.miraTexto}>Aponte para o QR da ficha</Text>
            </View>
            <Pressable onPress={() => setLanterna((l) => !l)} style={[est.lanterna, lanterna && est.lanternaLigada]} accessibilityRole="button" accessibilityLabel={lanterna ? 'Desligar a lanterna' : 'Ligar a lanterna'}>
              <Text style={[est.lanternaTexto, lanterna && { color: '#1F1B16' }]}>{lanterna ? 'Lanterna ligada' : 'Lanterna'}</Text>
            </Pressable>
          </>
        ) : <Permissao permissao={permissao} pedir={pedirPermissao} />}
      </View>

      <View style={est.base}>
        <View style={est.contadores}>
          <Text style={est.contador}><Text style={est.contadorNumero}>{balcao.entregues}</Text> {balcao.entregues === 1 ? 'entregue' : 'entregues'}</Text>
          <Text style={est.contador}><Text style={[est.contadorNumero, balcao.recusadas > 0 && { color: cores.perigo }]}>{balcao.recusadas}</Text> {balcao.recusadas === 1 ? 'recusada' : 'recusadas'}</Text>
        </View>
        <View style={est.acoes}>
          <Botao titulo="Digitar código" variante="escuro" style={{ flex: 1 }} onPress={() => setDigitando(true)} />
          <Botao titulo="Histórico" variante="secundario" style={{ flex: 1 }} onPress={() => router.push('/historico')} />
        </View>
        <View style={est.acoes}>
          <Botao titulo="Trocar operador" variante="secundario" style={{ flex: 1 }} onPress={() => { setOperador(null); router.replace('/'); }} />
          <Botao titulo="Configurações" variante="secundario" style={{ flex: 1 }} onPress={() => router.push('/sincronizacao')} />
        </View>
      </View>

      <Janela visivel={digitando} titulo="Digitar código" aoFechar={() => setDigitando(false)}>
        <Text style={{ color: cores.suave, marginBottom: espaco(3) }}>Para quando o QR não lê ou a ficha saiu sem QR. Confira os itens no papel.</Text>
        <Campo rotulo="Código da ficha" placeholder="L2-027" autoCapitalize="characters" autoCorrect={false} autoFocus value={codigo} onChangeText={setCodigo} onSubmitEditing={confirmarDigitado} returnKeyType="done" />
        <View style={est.acoes}>
          <Botao titulo="Cancelar" variante="secundario" style={{ flex: 1 }} onPress={() => { setDigitando(false); setCodigo(''); }} />
          <Botao titulo="Conferir" style={{ flex: 1 }} desabilitado={!codigo.trim()} onPress={confirmarDigitado} />
        </View>
      </Janela>

      {resultado ? <Resultado r={resultado} aoFechar={fechar} /> : null}
    </SafeAreaView>
  );
}

const est = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#111' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(3), paddingHorizontal: espaco(4), paddingVertical: espaco(3), backgroundColor: cores.superficie },
  topoTitulo: { fontSize: 19, fontWeight: '800', color: cores.texto },
  topoSub: { fontSize: 13, color: cores.suave, marginTop: 2 },
  faixa: { backgroundColor: cores.superficie, paddingHorizontal: espaco(4), paddingBottom: espaco(3) },
  visor: { flex: 1, backgroundColor: '#111', overflow: 'hidden' },
  mira: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: espaco(4) },
  quadro: { width: 240, height: 240, borderWidth: 4, borderColor: '#FFFFFF', borderRadius: 24 },
  miraTexto: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', textShadowColor: '#000', textShadowRadius: 6 },
  lanterna: { position: 'absolute', top: espaco(3), right: espaco(3), paddingHorizontal: espaco(3), paddingVertical: espaco(2), borderRadius: 20, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: '#0006' },
  lanternaLigada: { backgroundColor: '#FFE066', borderColor: '#FFE066' },
  lanternaTexto: { color: '#FFFFFF', fontWeight: '700' },
  semCamera: { flex: 1, justifyContent: 'center', padding: espaco(6), gap: espaco(4), backgroundColor: cores.fundo },
  semCameraTitulo: { fontSize: 22, fontWeight: '800', color: cores.texto },
  semCameraTexto: { fontSize: 15, color: cores.suave },
  base: { backgroundColor: cores.superficie, padding: espaco(4), gap: espaco(3) },
  contadores: { flexDirection: 'row', gap: espaco(6) },
  contador: { fontSize: 15, color: cores.suave },
  contadorNumero: { fontSize: 22, fontWeight: '800', color: cores.texto },
  acoes: { flexDirection: 'row', gap: espaco(2) },
  resultado: { alignItems: 'center', justifyContent: 'center', padding: espaco(6), gap: espaco(4) },
  icone: { width: 96, height: 96, borderRadius: 48, borderWidth: 5, textAlign: 'center', textAlignVertical: 'center', lineHeight: 86, fontSize: 56, fontWeight: '900' },
  tituloResultado: { fontSize: 34, fontWeight: '900', textAlign: 'center' },
  itens: { alignSelf: 'stretch', gap: espaco(2), paddingVertical: espaco(2) },
  item: { fontSize: 30, fontWeight: '700', textAlign: 'center' },
  qtd: { fontWeight: '900' },
  codigo: { fontSize: 24, fontWeight: '800', fontFamily: 'monospace', letterSpacing: 1 },
  detalhe: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
  dica: { position: 'absolute', bottom: espaco(8), fontSize: 14, fontWeight: '600', opacity: 0.85 },
});

export default protegida(Balcao, ['catalogo', 'operador']);
