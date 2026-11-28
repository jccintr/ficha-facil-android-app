import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { verificarPin } from '../lib/pin';
import { aplicarTecla, Botao, Janela, Teclado } from './componentes';
import { cores, espaco } from './tema';

/**
 * Escolha do operador + PIN. Usado no login e para autorizar ações de supervisor.
 * Se houver um só operador possível, já abre direto no PIN.
 */
export function PinOperador({ operadores, aoConfirmar, aoCancelar, titulo }) {
  const [escolhido, setEscolhido] = useState(operadores.length === 1 ? operadores[0] : null);
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState('');
  const [conferindo, setConferindo] = useState(false);

  async function confirmar(valor) {
    setConferindo(true);
    const ok = await verificarPin(valor, escolhido.pin_hash).catch(() => false);
    setConferindo(false);
    if (ok) {
      aoConfirmar(escolhido);
    } else {
      setErro('PIN incorreto');
      setPin('');
    }
  }

  function tecla(t) {
    setErro('');
    const novo = aplicarTecla(pin, t, 6);
    setPin(novo);
  }

  return (
    <View style={{ gap: espaco(3) }}>
      {titulo ? <Text style={{ fontSize: 18, fontWeight: '700', color: cores.texto }}>{titulo}</Text> : null}
      {!escolhido ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) }}>
          {operadores.map((o) => (
            <Pressable key={o.id} onPress={() => setEscolhido(o)}
              style={({ pressed }) => ({ width: '48%', padding: espaco(4), borderRadius: 12, borderWidth: 1, borderColor: cores.borda, backgroundColor: pressed ? cores.selecionado : cores.superficie })}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: cores.texto }}>{o.nome}</Text>
              <Text style={{ color: cores.suave }}>{o.papel === 'supervisor' ? 'Supervisor' : 'Operador'}</Text>
            </Pressable>
          ))}
          {operadores.length === 0 && <Text style={{ color: cores.suave }}>Nenhum operador disponível. Cadastre no backoffice e sincronize.</Text>}
        </View>
      ) : (
        <>
          <Pressable onPress={() => operadores.length > 1 && (setEscolhido(null), setPin(''), setErro(''))}>
            <Text style={{ fontSize: 16, color: cores.suave }}>
              {escolhido.nome}{operadores.length > 1 ? '  ·  trocar' : ''}
            </Text>
          </Pressable>
          <Text style={{ fontSize: 34, letterSpacing: 12, textAlign: 'center', color: cores.texto, minHeight: 44 }}>
            {'•'.repeat(pin.length) || ' '}
          </Text>
          {erro ? <Text style={{ color: cores.perigo, textAlign: 'center', fontWeight: '700' }}>{erro}</Text> : null}
          <Teclado onTecla={tecla} />
          <Botao titulo="Entrar" grande onPress={() => confirmar(pin)} desabilitado={pin.length < 4} carregando={conferindo} />
        </>
      )}
      {aoCancelar ? <Botao titulo="Cancelar" variante="secundario" onPress={aoCancelar} /> : null}
    </View>
  );
}

/** PinOperador numa janela, só com supervisores. */
export function JanelaSupervisor({ visivel, operadores, titulo = 'Autorização do supervisor', aoConfirmar, aoCancelar }) {
  return (
    <Janela visivel={visivel} aoFechar={aoCancelar}>
      {visivel ? (
        <PinOperador titulo={titulo} operadores={operadores.filter((o) => o.papel === 'supervisor')} aoConfirmar={aoConfirmar} aoCancelar={aoCancelar} />
      ) : null}
    </Janela>
  );
}
