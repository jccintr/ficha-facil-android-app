import { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../state/app';
import { formatBRL } from '../domain/money';
import { horaCurta } from '../print/layout';
import { descreverItens } from '../domain/venda';
import { Aviso, Botao, Campo, Cartao, Janela, Tela } from '../ui/componentes';
import { JanelaSupervisor } from '../ui/PinOperador';
import { cores, espaco } from '../ui/tema';
import { protegida } from '../ui/protegida';

function Vendas() {
  const { catalogo, listarVendas, reimprimir, cancelarVenda, operador } = useApp();
  const [vendas, setVendas] = useState([]);
  const [acao, setAcao] = useState(null); // { tipo: 'reimprimir', ficha } | { tipo: 'cancelar', venda, motivo? }
  const [motivo, setMotivo] = useState('');
  const [msg, setMsg] = useState(null);

  const listarRef = useRef(listarVendas);
  listarRef.current = listarVendas;
  const carregar = useCallback(() => { listarRef.current().then(setVendas); }, []);
  useFocusEffect(carregar);

  async function executar(fn, sucesso) {
    try {
      await fn();
      setMsg({ tipo: 'sucesso', texto: sucesso });
    } catch (err) {
      setMsg({ tipo: 'perigo', texto: err.message });
    }
    setAcao(null);
    setMotivo('');
    carregar();
  }

  function pedirReimpressao(ficha) {
    // a primeira impressão (que falhou) não precisa de supervisor; a 2ª via sim
    if (ficha.impressoes === 0) executar(() => reimprimir(ficha, operador), `Ficha ${ficha.codigo} impressa`);
    else setAcao({ tipo: 'reimprimir', ficha });
  }

  return (
    <Tela titulo="Últimas vendas" subtitulo="Deste caixa aberto" voltar={() => router.back()}>
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      {vendas.length === 0 ? <Text style={{ color: cores.suave }}>Nenhuma venda ainda.</Text> : null}
      {vendas.map((v) => (
        <Cartao key={v.id} style={v.status === 'cancelada' ? { opacity: 0.55 } : null}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '800', fontSize: 16, color: cores.texto }}>
              #{v.numero_local} · {horaCurta(v.criada_em)}{v.nome_cliente ? ` · ${v.nome_cliente}` : ''}
            </Text>
            <Text style={{ fontWeight: '800', fontSize: 16, color: cores.texto }}>{formatBRL(v.total_centavos)}</Text>
          </View>
          {v.status === 'cancelada' ? <Text style={{ color: cores.perigo, fontWeight: '700' }}>CANCELADA</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2), marginTop: espaco(2) }}>
            {v.fichas.map((f) => (
              <Pressable key={f.id} disabled={v.status === 'cancelada'} onPress={() => pedirReimpressao(f)}
                style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: f.impressoes === 0 ? cores.aviso : cores.borda }}>
                <Text style={{ fontWeight: '700', color: cores.texto }}>{f.codigo}</Text>
                <Text style={{ fontSize: 11, color: cores.suave }}>
                  {f.baixada ? 'retirada' : f.impressoes === 0 ? 'não impressa' : f.impressoes > 1 ? `${f.impressoes}x impressa` : descreverItens(f.impressao.itens)}
                </Text>
              </Pressable>
            ))}
          </View>
          {v.status === 'ativa' ? (
            <Botao titulo="Cancelar venda" variante="secundario" style={{ marginTop: espaco(3) }} onPress={() => setAcao({ tipo: 'cancelar', venda: v })} />
          ) : null}
        </Cartao>
      ))}

      <Janela visivel={acao?.tipo === 'cancelar' && !acao.motivoOk} titulo={`Cancelar venda #${acao?.venda?.numero_local ?? ''}`} aoFechar={() => setAcao(null)}>
        <Text style={{ color: cores.suave, marginBottom: 12 }}>Todas as fichas desta venda ficam inválidas. Recolha as fichas e devolva o valor.</Text>
        <Campo rotulo="Motivo" value={motivo} onChangeText={setMotivo} maxLength={200} />
        <View style={{ flexDirection: 'row', gap: espaco(2) }}>
          <Botao titulo="Voltar" variante="secundario" style={{ flex: 1 }} onPress={() => setAcao(null)} />
          <Botao titulo="Continuar" variante="perigo" style={{ flex: 1 }} desabilitado={!motivo.trim()} onPress={() => setAcao({ ...acao, motivoOk: true })} />
        </View>
      </Janela>

      <JanelaSupervisor
        visivel={acao?.tipo === 'reimprimir' || Boolean(acao?.motivoOk)}
        operadores={catalogo.operadores}
        titulo={acao?.tipo === 'reimprimir' ? `2ª via da ficha ${acao.ficha.codigo}` : 'Autorizar cancelamento'}
        aoCancelar={() => setAcao(null)}
        aoConfirmar={(sup) => (acao.tipo === 'reimprimir'
          ? executar(() => reimprimir(acao.ficha, sup), `2ª via da ficha ${acao.ficha.codigo} impressa`)
          : executar(() => cancelarVenda(acao.venda.id, sup, motivo.trim()), `Venda #${acao.venda.numero_local} cancelada`))}
      />
    </Tela>
  );
}

export default protegida(Vendas, ['catalogo', 'sessao']);
