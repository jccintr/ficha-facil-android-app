import { Redirect } from 'expo-router';
import { useApp } from '../state/app';
import { Carregando } from '../ui/componentes';

/** Decide para onde ir conforme o estado do aparelho. */
export default function Inicio() {
  const { pronto, pareado, catalogo, operador, sessao } = useApp();
  if (!pronto) return <Carregando texto="Abrindo…" />;
  if (!pareado) return <Redirect href="/configurar" />;
  if (!operador) return <Redirect href="/login" />;
  if (catalogo.aparelho.modo === 'balcao') return <Redirect href="/balcao" />;
  if (!sessao) return <Redirect href="/abertura" />;
  return <Redirect href="/venda" />;
}
