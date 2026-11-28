import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../state/app';
import { adicionar, alternarModo, carrinhoVazio, contarFichas, decrementar, detalhar, porSetor, remover, total } from '../domain/carrinho';
import { formatBRL } from '../domain/money';
import { Aviso, Botao, Janela, s } from '../ui/componentes';
import { SyncBadge } from '../ui/SyncBadge';
import { cores, espaco } from '../ui/tema';
import { protegida } from '../ui/protegida';

function ItemBotao({ item, quantidade, onPress }) {
  return (
    <Pressable onPress={onPress}
      style={({ pressed }) => ({
        width: '31.5%', minHeight: 92, borderRadius: 12, padding: espaco(2), justifyContent: 'space-between',
        backgroundColor: quantidade ? cores.selecionado : cores.superficie, borderWidth: 2, borderColor: quantidade ? cores.primaria : cores.borda,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: cores.texto }} numberOfLines={2}>{item.nome}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: cores.suave, fontSize: 13 }}>{formatBRL(item.preco_centavos)}</Text>
        {quantidade ? (
          <View style={{ backgroundColor: cores.primaria, borderRadius: 12, minWidth: 24, paddingHorizontal: 6, alignItems: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '800' }}>{quantidade}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function LinhaCarrinho({ linha, onMais, onMenos, onRemover }) {
  return (
    <View style={{ paddingVertical: espaco(2), borderBottomWidth: 1, borderColor: cores.borda, gap: espaco(2) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: cores.texto, flex: 1 }}>{linha.item.nome}</Text>
        <Text style={{ fontSize: 16, fontWeight: '700', color: cores.texto }}>{formatBRL(linha.subtotal)}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(2) }}>
        <Botao titulo="−" variante="secundario" onPress={onMenos} style={{ minWidth: 48 }} />
        <Text style={{ fontSize: 18, fontWeight: '800', minWidth: 28, textAlign: 'center' }}>{linha.quantidade}</Text>
        <Botao titulo="+" variante="secundario" onPress={onMais} style={{ minWidth: 48 }} />
        <View style={{ flex: 1 }} />
        <Pressable onPress={onRemover} hitSlop={10}><Text style={{ color: cores.perigo, fontSize: 22, paddingHorizontal: 6 }}>✕</Text></Pressable>
      </View>
    </View>
  );
}

/** Cabeçalho do setor no carrinho: como as fichas do setor vão sair. */
function GrupoSetor({ grupo, onModo }) {
  const unidades = grupo.linhas.reduce((n, l) => n + l.quantidade, 0);
  const unica = grupo.modo === 'unica';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: espaco(3), gap: espaco(2) }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, fontWeight: '800', color: cores.suave, textTransform: 'uppercase' }}>{grupo.setor.nome}</Text>
        <Text style={{ color: cores.suave, fontSize: 12 }}>
          {unica ? '1 ficha com tudo' : `${unidades} ficha(s), uma por unidade`}{grupo.setor.tipo === 'preparo' ? ' + canhoto' : ''}
        </Text>
      </View>
      {unidades > 1 ? (
        <Botao variante={unica ? 'escuro' : 'secundario'} onPress={onModo} style={{ minHeight: 40 }} titulo={unica ? 'Ficha única' : 'Separadas'} />
      ) : null}
    </View>
  );
}

function Venda() {
  useKeepAwake();
  const { catalogo, operador, carrinho, setCarrinho, mapas, treino } = useApp();
  const [setorId, setSetorId] = useState(catalogo.setores[0]?.id);
  const [verCarrinho, setVerCarrinho] = useState(false);

  const itensDoSetor = useMemo(() => catalogo.itens.filter((i) => i.setor_id === setorId), [catalogo, setorId]);
  const qtd = Object.fromEntries(carrinho.linhas.map((l) => [l.itemId, l.quantidade]));
  const linhas = detalhar(carrinho, mapas.itens);
  const totalVenda = total(carrinho, mapas.itens);
  const nFichas = contarFichas(carrinho, mapas);
  const grupos = porSetor(carrinho, mapas);
  const ativo = catalogo.evento.status === 'ativo';
  const passaDoTreino = Boolean(treino && nFichas > treino.restantes);

  return (
    <SafeAreaView style={s.tela} edges={['top', 'bottom']}>
      <View style={[s.cabecalho, { paddingVertical: espaco(2) }]}>
        <View style={{ flex: 1 }}>
          <Text style={[s.titulo, { fontSize: 17 }]} numberOfLines={1}>{catalogo.evento.nome}</Text>
          <Text style={s.subtitulo}>Caixa {catalogo.aparelho.numero} · {operador.nome}</Text>
        </View>
        <SyncBadge />
        <Botao titulo="Menu" variante="secundario" onPress={() => router.push('/menu')} style={{ minHeight: 40 }} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, backgroundColor: cores.superficie }}
        contentContainerStyle={{ paddingHorizontal: espaco(3), paddingVertical: espaco(2), gap: espaco(2) }}>
        {catalogo.setores.map((st) => (
          <Pressable key={st.id} onPress={() => setSetorId(st.id)}
            style={{ paddingHorizontal: espaco(4), paddingVertical: espaco(2), borderRadius: 20, backgroundColor: st.id === setorId ? cores.secundaria : cores.fundo }}>
            <Text style={{ color: st.id === setorId ? '#fff' : cores.texto, fontWeight: '700' }}>{st.nome}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: espaco(3), flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) }}>
        {!ativo ? <Aviso tipo="aviso">Evento {catalogo.evento.status}: vendas bloqueadas.</Aviso> : null}
        {treino ? (
          <View style={{ width: '100%' }}>
            <Aviso tipo={treino.restantes ? 'aviso' : 'perigo'}>
              {treino.restantes
                ? `TREINO: ${treino.usadas} de ${treino.limite} fichas usadas. As fichas saem marcadas "sem valor".`
                : `TREINO encerrado: as ${treino.limite} fichas de teste já foram usadas.`}
            </Aviso>
          </View>
        ) : null}
        {itensDoSetor.map((item) => (
          <ItemBotao key={item.id} item={item} quantidade={qtd[item.id]} onPress={() => ativo && setCarrinho(adicionar(carrinho, item))} />
        ))}
      </ScrollView>

      <View style={{ backgroundColor: cores.superficie, borderTopWidth: 1, borderColor: cores.borda, padding: espaco(3), flexDirection: 'row', alignItems: 'center', gap: espaco(3) }}>
        <Pressable style={{ flex: 1 }} onPress={() => linhas.length && setVerCarrinho(true)}>
          <Text style={{ fontSize: 24, fontWeight: '800', color: cores.texto }}>{formatBRL(totalVenda)}</Text>
          <Text style={{ color: cores.suave }}>
            {passaDoTreino ? `Treino: só restam ${treino.restantes} ficha(s)` : linhas.length ? `${nFichas} ficha(s) · toque para ver` : 'Toque nos itens para vender'}
          </Text>
        </Pressable>
        <Botao titulo="Cobrar" grande onPress={() => router.push('/pagamento')} desabilitado={!linhas.length || !ativo || passaDoTreino} style={{ minWidth: 140 }} />
      </View>

      <Janela visivel={verCarrinho && linhas.length > 0} titulo="Itens da venda" aoFechar={() => setVerCarrinho(false)}>
        <ScrollView style={{ maxHeight: 420 }}>
          {grupos.map((g) => (
            <View key={g.setor.id}>
              <GrupoSetor grupo={g} onModo={() => setCarrinho(alternarModo(carrinho, g.setor))} />
              {g.linhas.map((l) => (
                <LinhaCarrinho key={l.itemId} linha={l}
                  onMais={() => setCarrinho(adicionar(carrinho, l.item))}
                  onMenos={() => setCarrinho(decrementar(carrinho, l.itemId))}
                  onRemover={() => setCarrinho(remover(carrinho, l.itemId))} />
              ))}
            </View>
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: espaco(2), marginTop: espaco(3) }}>
          <Botao titulo="Limpar" variante="secundario" style={{ flex: 1 }} onPress={() => { setCarrinho(carrinhoVazio()); setVerCarrinho(false); }} />
          <Botao titulo="Fechar" style={{ flex: 1 }} onPress={() => setVerCarrinho(false)} />
        </View>
      </Janela>
    </SafeAreaView>
  );
}

export default protegida(Venda, ['catalogo', 'operador', 'sessao']);
