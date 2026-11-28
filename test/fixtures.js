let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`;

const setores = [
  { id: 'sL', nome: 'Lanches', prefixo: 'L', tipo: 'preparo', modo_padrao: 'unica', ordem: 0 },
  { id: 'sB', nome: 'Bebidas', prefixo: 'B', tipo: 'pronta_entrega', modo_padrao: 'individual', ordem: 1 },
];
const itens = [
  { id: 'xbur', setor_id: 'sL', nome: 'X-Burger', nome_impressao: 'X-BURGER', codigo: 'XBUR', preco_centavos: 2500 },
  { id: 'xsal', setor_id: 'sL', nome: 'X-Salada', nome_impressao: 'X-SALADA', codigo: 'XSAL', preco_centavos: 2800 },
  { id: 'cerv', setor_id: 'sB', nome: 'Cerveja', nome_impressao: 'CERVEJA', codigo: 'CERV', preco_centavos: 1000 },
  { id: 'refr', setor_id: 'sB', nome: 'Refrigerante', nome_impressao: 'REFRIGERANTE', codigo: 'REFR', preco_centavos: 600 },
];
const catalogo = {
  aparelho: { id: 'ap2', numero: 2, nome: 'Caixa 2', modo: 'caixa', setores: [] },
  evento: { id: 'ev', nome: 'Festa', nome_curto: 'FESTA DEMO', codigo: 'DEMO', status: 'ativo', qr_ativo: true, catalogo_versao: 3, chaves_qr: ['chave-atual'] },
  setores,
  itens,
  operadores: [],
  ultimos: { fichas: {}, venda_numero: 0 },
};
const mapas = () => ({ itens: new Map(itens.map((i) => [i.id, i])), setores: new Map(setores.map((s) => [s.id, s])) });
const AGORA = '2027-02-13T22:47:00.000Z'; // 19:47 em Brasília

module.exports = { uuid, setores, itens, catalogo, mapas, AGORA };
