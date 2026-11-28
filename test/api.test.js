import { ApiError, criarApi, OfflineError } from '../src/data/api';

const resposta = (status, body) => ({ ok: status < 400, status, json: async () => { if (body === undefined) throw new Error('sem json'); return body; } });

describe('api', () => {
  it('monta as requisições com token e corpo', async () => {
    const fetchImpl = jest.fn(async () => resposta(200, { ok: true }));
    const api = criarApi({ baseUrl: 'http://10.0.0.5:3000//', getToken: () => 'tok', fetchImpl });
    await api.catalogo();
    await api.push({ vendas: [] });
    await api.pull(7);
    await api.health();
    expect(fetchImpl.mock.calls.map(([url, o]) => [url, o.method])).toEqual([
      ['http://10.0.0.5:3000/app/catalogo', 'GET'],
      ['http://10.0.0.5:3000/app/sync/push', 'POST'],
      ['http://10.0.0.5:3000/app/sync/pull?desde=7', 'GET'],
      ['http://10.0.0.5:3000/health', 'GET'],
    ]);
    expect(fetchImpl.mock.calls[0][1].headers).toEqual({ Accept: 'application/json', Authorization: 'Bearer tok' });
    expect(fetchImpl.mock.calls[1][1]).toMatchObject({ body: '{"vendas":[]}', headers: { 'Content-Type': 'application/json' } });
  });

  it('parear vai sem token', async () => {
    const fetchImpl = jest.fn(async () => resposta(200, { token: 't' }));
    expect(await criarApi({ baseUrl: 'http://x', fetchImpl }).parear('123456')).toEqual({ token: 't' });
    expect(fetchImpl.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
  });

  it('erros HTTP viram ApiError com a mensagem da API', async () => {
    const api = (r) => criarApi({ baseUrl: 'http://x', fetchImpl: async () => r });
    await expect(api(resposta(400, { erro: 'Código inválido ou expirado', detalhes: [1] })).parear('1')).rejects.toMatchObject({ status: 400, message: 'Código inválido ou expirado', detalhes: [1] });
    const semCorpo = api(resposta(502)).catalogo();
    await expect(semCorpo).rejects.toBeInstanceOf(ApiError);
    await expect(api(resposta(502)).catalogo()).rejects.toThrow('Erro 502');
  });

  it('sem rede ou sem resposta viram OfflineError', async () => {
    const semRede = criarApi({ baseUrl: 'http://x', fetchImpl: async () => { throw new TypeError('Network request failed'); } });
    await expect(semRede.catalogo()).rejects.toBeInstanceOf(OfflineError);
    await expect(semRede.catalogo()).rejects.toThrow('Sem conexão com o servidor');
    const lento = criarApi({
      baseUrl: 'http://x',
      timeoutMs: 5,
      fetchImpl: (_url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))),
    });
    await expect(lento.catalogo()).rejects.toThrow('Servidor não respondeu a tempo');
  });

  it('usa o fetch global por padrão', async () => {
    const original = global.fetch;
    global.fetch = jest.fn(async () => resposta(200, { ok: 1 }));
    try {
      expect(await criarApi({ baseUrl: 'http://x' }).health()).toEqual({ ok: 1 });
    } finally {
      global.fetch = original;
    }
  });
});
