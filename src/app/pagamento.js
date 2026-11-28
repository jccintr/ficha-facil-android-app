import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/app';
import { contarFichas, detalhar, total } from '../domain/carrinho';
import { digitosParaCentavos, formatBRL } from '../domain/money';
import { adicionarPagamento, FORMAS, removerPagamento, resumo, rotuloForma } from '../domain/pagamento';
import { uuid } from '../lib/uuid';
import { Aviso, Botao, Campo, Cartao, Linha, Tela } from '../ui/componentes';
import { ValorTeclado } from '../ui/ValorTeclado';
import { cores, espaco } from '../ui/tema';
import { protegida } from '../ui/protegida';

const ATALHOS = [1000, 2000, 5000, 10000];

function Pagamento() {
  const { carrinho, mapas, nomeCliente, setNomeCliente, registrarVenda, imprimirFichas } = useApp();
  const [pagamentos, setPagamentos] = useState([]);
  const [forma, setForma] = useState('dinheiro');
  const [digitos, setDigitos] = useState('');
  const [fase, setFase] = useState('pagando'); // pagando | imprimindo | erroImpressao | concluido
  const [progresso, setProgresso] = useState({ feito: 0, total: 0 });
  const [venda, setVenda] = useState(null); // { venda, fichas } depois de gravada
  const [erro, setErro] = useState(null);

  const linhas = detalhar(carrinho, mapas.itens);
  const totalVenda = venda ? venda.venda.total_centavos : total(carrinho, mapas.itens);
  const r = resumo(totalVenda, venda ? venda.venda.pagamentos : pagamentos);
  const temPreparo = linhas.some((l) => mapas.setores.get(l.item.setor_id).tipo === 'preparo');

  function lancar(valor) {
    setPagamentos(adicionarPagamento(totalVenda, pagamentos, forma, valor, uuid()));
    setDigitos('');
  }

  async function imprimir(fichas) {
    setFase('imprimindo');
    setErro(null);
    try {
      await imprimirFichas(fichas, (feito, t) => setProgresso({ feito, total: t }));
      setFase('concluido');
    } catch (err) {
      setErro(err.message);
      setFase('erroImpressao');
    }
  }

  async function confirmar() {
    try {
      const v = await registrarVenda(pagamentos);
      setVenda(v);
      setProgresso({ feito: 0, total: v.fichas.length });
      await imprimir(v.fichas);
    } catch (err) {
      setErro(err.message);
    }
  }

  const novaVenda = () => router.replace('/venda');

  if (fase !== 'pagando') {
    return (
      <Tela titulo={fase === 'concluido' ? 'Venda concluída' : 'Imprimindo fichas'}>
        {r.troco > 0 ? (
          <Cartao style={{ alignItems: 'center', borderColor: cores.sucesso, borderWidth: 2 }}>
            <Text style={{ color: cores.suave, fontSize: 16 }}>Troco</Text>
            <Text style={{ fontSize: 48, fontWeight: '900', color: cores.sucesso }}>{formatBRL(r.troco)}</Text>
          </Cartao>
        ) : null}
        <Cartao>
          <Text style={{ fontSize: 18, fontWeight: '700', color: cores.texto }}>
            {fase === 'imprimindo' ? `Imprimindo ${progresso.feito + 1 > progresso.total ? progresso.total : progresso.feito + 1} de ${progresso.total}…` : null}
            {fase === 'concluido' ? `${progresso.total} ficha(s) impressa(s)` : null}
            {fase === 'erroImpressao' ? 'A impressão falhou' : null}
          </Text>
          <Text style={{ color: cores.suave, marginTop: 4 }}>{venda?.fichas.map((f) => f.codigo).join('  ')}</Text>
        </Cartao>
        {fase === 'erroImpressao' ? (
          <>
            <Aviso tipo="perigo">{erro}</Aviso>
            <Text style={{ color: cores.suave }}>A venda já está gravada. Tente de novo ou imprima depois em Menu › Últimas vendas.</Text>
            <Botao titulo="Tentar imprimir de novo" grande onPress={() => imprimir(venda.fichas.slice(progresso.feito))} />
            <Botao titulo="Imprimir depois" variante="secundario" onPress={novaVenda} />
          </>
        ) : null}
        {fase === 'concluido' ? <Botao titulo="Nova venda" grande onPress={novaVenda} /> : null}
      </Tela>
    );
  }

  return (
    <Tela titulo="Pagamento" subtitulo={`${contarFichas(carrinho, mapas)} ficha(s)`} voltar={() => router.back()}>
      <Cartao>
        <Linha rotulo="Total" valor={formatBRL(totalVenda)} forte />
        {pagamentos.map((p) => (
          <Pressable key={p.id} onPress={() => setPagamentos(removerPagamento(pagamentos, p.id))}>
            <Linha rotulo={`${rotuloForma(p.forma)}${p.forma === 'dinheiro' ? ` (recebido ${formatBRL(p.recebido_centavos)})` : ''}  ✕`} valor={formatBRL(p.valor_centavos)} />
          </Pressable>
        ))}
        {r.falta > 0 ? <Linha rotulo="Falta" valor={formatBRL(r.falta)} forte /> : null}
        {r.troco > 0 ? <Linha rotulo="Troco" valor={formatBRL(r.troco)} forte /> : null}
      </Cartao>

      {temPreparo ? <Campo rotulo="Nome do cliente (sai no canhoto, opcional)" value={nomeCliente} onChangeText={setNomeCliente} maxLength={20} autoCapitalize="characters" /> : null}

      {!r.completo ? (
        <>
          <View style={{ flexDirection: 'row', gap: espaco(2) }}>
            {FORMAS.map((f) => (
              <Botao key={f.forma} titulo={f.rotulo} variante={forma === f.forma ? 'escuro' : 'secundario'} style={{ flex: 1, paddingHorizontal: 4 }} onPress={() => setForma(f.forma)} />
            ))}
          </View>
          <Botao titulo={`${rotuloForma(forma)}: valor exato ${formatBRL(r.falta)}`} variante="sucesso" grande onPress={() => lancar(r.falta)} />
          {forma === 'dinheiro' ? (
            <View style={{ flexDirection: 'row', gap: espaco(2) }}>
              {ATALHOS.filter((v) => v > r.falta).map((v) => (
                <Botao key={v} titulo={formatBRL(v).replace(',00', '')} variante="secundario" style={{ flex: 1 }} onPress={() => lancar(v)} />
              ))}
            </View>
          ) : null}
          <ValorTeclado rotulo={forma === 'dinheiro' ? 'Valor recebido' : 'Valor'} digitos={digitos} onChange={setDigitos} />
          <Botao titulo="Lançar valor" variante="escuro" onPress={() => lancar(digitosParaCentavos(digitos))} desabilitado={!digitosParaCentavos(digitos)} />
        </>
      ) : (
        <Botao titulo="Confirmar e imprimir" grande onPress={confirmar} />
      )}
      {erro ? <Aviso tipo="perigo">{erro}</Aviso> : null}
    </Tela>
  );
}

export default protegida(Pagamento, ['catalogo', 'operador', 'sessao']);
