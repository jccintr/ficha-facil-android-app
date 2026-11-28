import * as repo from '../src/data/repo';
import { avaliar, interpretar, motivoParaApi, normalizarCodigo, vaiParaApi } from '../src/domain/baixa';
import { montarQr } from '../src/domain/qr';
const { abrirBanco } = require('./sqlite');
const { catalogo, AGORA } = require('./fixtures');

const balcao = (setores = []) => ({ ...catalogo, aparelho: { id: 'b1', numero: 9, nome: 'Balcão lanches', modo: 'balcao', setores } });
const qr = (codigo, itens = [{ codigo: 'XBUR', quantidade: 2 }], evento = 'DEMO', chave = 'chave-atual') => montarQr({ evento, codigo, itens }, chave);
const ler = (texto, cat = balcao()) => interpretar({ qr: texto }, cat.evento);

describe('código digitado', () => {
  it('normaliza maiúsculas, espaços e o sequencial', () => {
    expect(normalizarCodigo('l2-27')).toBe('L2-027');
    expect(normalizarCodigo(' L 02-1 ')).toBe('L2-001');
    expect(normalizarCodigo('L2-1234')).toBe('L2-1234');
    expect(normalizarCodigo('L2027')).toBeNull();
    expect(normalizarCodigo(null)).toBeNull();
  });
});

describe('leitura', () => {
  it('QR válido traz código e itens; digitado traz só o código', () => {
    expect(ler(qr('L2-027'))).toEqual({ origem: 'qr', codigo: 'L2-027', itens: [{ codigo: 'XBUR', quantidade: 2 }] });
    expect(interpretar({ digitado: 'l2-27' }, catalogo.evento)).toEqual({ origem: 'digitado', codigo: 'L2-027', itens: null });
    expect(interpretar({ digitado: 'abc' }, catalogo.evento)).toEqual({ recusa: 'codigo_invalido' });
  });

  it('recusa outro evento, assinatura errada, texto qualquer e código fora do padrão', () => {
    expect(ler(qr('L2-027', undefined, 'OUTRO'))).toEqual({ recusa: 'outro_evento', eventoLido: 'OUTRO' });
    expect(ler(qr('L2-027', undefined, 'DEMO', 'chave-falsa'))).toEqual({ recusa: 'nao_reconhecida' });
    expect(ler('https://exemplo.com')).toEqual({ recusa: 'nao_reconhecida' });
    expect(ler(qr('LX-1'))).toEqual({ recusa: 'nao_reconhecida' });
    expect(interpretar({ qr: qr('L2-027') }, { codigo: 'DEMO' })).toEqual({ recusa: 'nao_reconhecida' }); // sem chaves no catálogo
    expect(interpretar({}, catalogo.evento)).toEqual({ recusa: 'nao_reconhecida' });
  });
});

describe('avaliação', () => {
  const cat = balcao();
  it('válida mostra os itens com o nome do cardápio', () => {
    const r = avaliar({ lido: ler(qr('L2-027', [{ codigo: 'XBUR', quantidade: 2 }, { codigo: 'NOVO', quantidade: 1 }])), catalogo: cat });
    expect(r).toMatchObject({ resultado: 'valida', titulo: 'Pode entregar', codigo: 'L2-027', setor: 'Lanches' });
    expect(r.itens).toEqual([{ codigo: 'XBUR', quantidade: 2, nome: 'X-Burger' }, { codigo: 'NOVO', quantidade: 1, nome: 'NOVO' }]);
    const digitado = avaliar({ lido: interpretar({ digitado: 'B2-001' }, cat.evento), catalogo: cat });
    expect(digitado).toMatchObject({ resultado: 'valida', titulo: 'Confira no papel e entregue', itens: [] });
  });

  it('recusas em ordem: leitura, setor desconhecido, cancelada, já utilizada', () => {
    expect(avaliar({ lido: { recusa: 'outro_evento' }, catalogo: cat })).toMatchObject({ resultado: 'recusada', titulo: 'Ficha de outro evento', codigo: null });
    const z = avaliar({ lido: ler(qr('Z1-001')), catalogo: cat });
    expect(z).toMatchObject({ resultado: 'recusada', motivo: 'setor_desconhecido', setor: null, itens: [{ nome: 'X-Burger' }] });
    const anterior = { baixada_em: AGORA, onde: 'Balcão 2' };
    expect(avaliar({ lido: ler(qr('L2-001')), catalogo: cat, cancelada: true, anterior })).toMatchObject({ motivo: 'cancelada' });
    expect(avaliar({ lido: ler(qr('L2-001')), catalogo: cat, anterior })).toMatchObject({ motivo: 'ja_utilizada', anterior });
  });

  it('ficha de setor que este balcão não atende vira aviso', () => {
    const r = avaliar({ lido: ler(qr('L2-001')), catalogo: balcao(['sB']) });
    expect(r).toMatchObject({ resultado: 'aviso', motivo: 'outro_setor', titulo: 'Esta ficha é de Lanches', detalhe: 'Este balcão entrega Bebidas.' });
    const cat2 = { ...balcao(['sB', 'sD']), setores: [...catalogo.setores, { id: 'sD', nome: 'Doces', prefixo: 'D' }] };
    expect(avaliar({ lido: ler(qr('L2-001')), catalogo: cat2 }).detalhe).toBe('Este balcão entrega Bebidas e Doces.');
    expect(avaliar({ lido: ler(qr('L2-001')), catalogo: balcao(['sumiu']) }).detalhe).toBe('Este balcão entrega .');
    expect(avaliar({ lido: ler(qr('L2-001')), catalogo: balcao(['sL']) }).resultado).toBe('valida');
    expect(avaliar({ lido: ler(qr('L2-001')), catalogo: { ...cat, aparelho: { modo: 'balcao' } } }).resultado).toBe('valida');
  });

  it('motivo curto para a API e o que vai para a fila', () => {
    expect(motivoParaApi({ motivo: 'outro_setor', setor: 'Lanches' })).toBe('Outro setor (Lanches)');
    expect(motivoParaApi({ motivo: 'ja_utilizada' })).toBe('Ficha já utilizada');
    expect(motivoParaApi({ motivo: 'outro_setor', setor: 'X'.repeat(80) })).toHaveLength(60);
    expect(vaiParaApi({ codigo: 'L2-001' })).toBe(true);
    expect(vaiParaApi({ codigo: null })).toBe(false);
  });
});

describe('banco do balcão', () => {
  async function novoBanco() {
    const db = await abrirBanco();
    await repo.migrar(db);
    return db;
  }
  let n = 0;
  const processar = (db, lido, cat = balcao(), agora = AGORA) => repo.processarLeitura(db, { lido, catalogo: cat, operadorId: 'op', id: `b${(n += 1)}`, agora });
  const fila = (db) => db.getAllAsync('SELECT tipo, payload FROM fila ORDER BY seq').then((r) => r.map((x) => JSON.parse(x.payload)));

  it('entrega, recusa a segunda leitura e põe as duas na fila', async () => {
    const db = await novoBanco();
    const lido = ler(qr('L2-001'));
    expect(await processar(db, lido)).toMatchObject({ resultado: 'valida', em: AGORA });
    const de_novo = await processar(db, lido, balcao(), '2027-02-13T22:48:00.000Z');
    expect(de_novo).toMatchObject({ motivo: 'ja_utilizada', anterior: { baixada_em: AGORA, onde: 'neste balcão' } });
    expect(await fila(db)).toEqual([
      expect.objectContaining({ codigo: 'L2-001', operador_id: 'op', valida: true, motivo_recusa: null, baixada_em: AGORA }),
      expect.objectContaining({ codigo: 'L2-001', valida: false, motivo_recusa: 'Ficha já utilizada' }),
    ]);
  });

  it('usa o feed dos outros aparelhos e não manda para a API o que não tem código', async () => {
    const db = await novoBanco();
    await repo.aplicarFeed(db, [
      { tipo: 'baixa', dados: { codigo: 'L2-002', baixada_em: AGORA, aparelho_nome: 'Balcão 2', aparelho_numero: 4 } },
      { tipo: 'baixa', dados: { codigo: 'L2-003', baixada_em: AGORA, aparelho_numero: 5 } },
      { tipo: 'baixa', dados: { codigo: 'L2-004', baixada_em: AGORA } },
      { tipo: 'cancelamento', dados: { codigos: ['L2-005'] } },
    ], 4);
    expect((await processar(db, ler(qr('L2-002')))).anterior).toEqual({ baixada_em: AGORA, onde: 'Balcão 2' });
    expect((await processar(db, ler(qr('L2-003')))).anterior.onde).toBe('aparelho 5');
    expect((await processar(db, ler(qr('L2-004')))).anterior.onde).toBeNull();
    expect((await processar(db, ler(qr('L2-005')))).motivo).toBe('cancelada');
    expect((await processar(db, ler('lixo'))).motivo).toBe('nao_reconhecida');
    expect((await fila(db)).map((b) => b.codigo)).toEqual(['L2-002', 'L2-003', 'L2-004', 'L2-005']);

    const lista = await repo.listarBaixas(db);
    expect(lista.map((b) => b.motivo)[0]).toBe('nao_reconhecida');
    expect(lista).toHaveLength(5);
    expect(await repo.contarBaixas(db)).toEqual({ entregues: 0, recusadas: 5 });
    await processar(db, ler(qr('L2-006')));
    expect(await repo.contarBaixas(db)).toEqual({ entregues: 1, recusadas: 5 });
    await repo.resetar(db);
    expect(await repo.listarBaixas(db)).toEqual([]);
  });

  it('aparelho antigo ganha a coluna de onde foi a baixa', async () => {
    const db = await abrirBanco();
    await db.execAsync('CREATE TABLE baixas_remotas (codigo TEXT PRIMARY KEY NOT NULL, baixada_em TEXT)');
    await repo.migrar(db);
    await repo.migrar(db);
    expect((await db.getAllAsync('PRAGMA table_info(baixas_remotas)')).map((c) => c.name)).toContain('onde');
  });
});
