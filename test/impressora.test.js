import { criarImpressora, SIMULADA } from '../src/print/impressora';
import { blocosTeste } from '../src/print/layout';

const nativoFake = (over = {}) => ({
  hasPermission: jest.fn(async () => true),
  isEnabled: jest.fn(async () => true),
  listBonded: jest.fn(async () => [{ name: 'MPT-II', address: 'AA:BB' }]),
  connect: jest.fn(async () => true),
  write: jest.fn(async () => 10),
  disconnect: jest.fn(async () => {}),
  ...over,
});

describe('impressora', () => {
  const doc = blocosTeste({ caixa: 1 });

  it('sem módulo nativo, tudo é simulado', async () => {
    const aoSimular = jest.fn();
    const imp = criarImpressora({ nativo: null, pedirPermissao: jest.fn(), aoSimular });
    expect(imp.temBluetooth).toBe(false);
    expect(await imp.listar()).toEqual([SIMULADA]);
    const progresso = jest.fn();
    await imp.imprimir('AA:BB', [doc, doc], progresso);
    expect(aoSimular).toHaveBeenCalledWith(expect.stringContaining('Teste de impressao'));
    expect(progresso.mock.calls).toEqual([[1, 2], [2, 2]]);
    await imp.desconectar();
  });

  it('lista as pareadas e imprime via Bluetooth, documento a documento', async () => {
    const nativo = nativoFake();
    const imp = criarImpressora({ nativo, pedirPermissao: jest.fn(), aoSimular: jest.fn(), opcoes: { cortar: true } });
    expect(imp.temBluetooth).toBe(true);
    expect(await imp.listar()).toEqual([{ name: 'MPT-II', address: 'AA:BB' }, SIMULADA]);
    await imp.imprimir('AA:BB', [doc, doc]);
    expect(nativo.connect).toHaveBeenCalledWith('AA:BB');
    expect(nativo.write).toHaveBeenCalledTimes(2);
    expect(typeof nativo.write.mock.calls[0][0]).toBe('string');
    await imp.desconectar();
    expect(nativo.disconnect).toHaveBeenCalled();
  });

  it('a impressora simulada funciona mesmo com Bluetooth', async () => {
    const nativo = nativoFake();
    const aoSimular = jest.fn();
    await criarImpressora({ nativo, pedirPermissao: jest.fn(), aoSimular }).imprimir(SIMULADA.address, [doc]);
    expect(aoSimular).toHaveBeenCalled();
    expect(nativo.connect).not.toHaveBeenCalled();
  });

  it('pede permissão, avisa Bluetooth desligado e exige impressora escolhida', async () => {
    const semPermissao = nativoFake({ hasPermission: jest.fn(async () => false) });
    const nega = criarImpressora({ nativo: semPermissao, pedirPermissao: async () => false, aoSimular: jest.fn() });
    await expect(nega.listar()).rejects.toThrow('Permissão de Bluetooth negada');
    const concede = criarImpressora({ nativo: semPermissao, pedirPermissao: async () => true, aoSimular: jest.fn() });
    await expect(concede.listar()).resolves.toHaveLength(2);
    await concede.imprimir('AA:BB', [doc]);
    const desligado = criarImpressora({ nativo: nativoFake({ isEnabled: async () => false }), pedirPermissao: jest.fn(), aoSimular: jest.fn() });
    await expect(desligado.listar()).rejects.toThrow('Ligue o Bluetooth');
    await expect(desligado.imprimir(null, [doc])).rejects.toThrow('Escolha uma impressora');
  });
});
