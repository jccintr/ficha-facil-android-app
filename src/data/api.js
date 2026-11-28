export class ApiError extends Error {
  constructor(status, message, detalhes) {
    super(message);
    this.status = status;
    this.detalhes = detalhes;
  }
}

/** Erro de rede (sem resposta do servidor). */
export class OfflineError extends Error {}

/**
 * Cliente da API para o aparelho. `getToken` é chamado a cada requisição.
 * @param {{ baseUrl: string, getToken?: () => string|null, fetchImpl?: typeof fetch, timeoutMs?: number }} opts
 */
export function criarApi({ baseUrl, getToken = () => null, fetchImpl = fetch, timeoutMs = 15000 }) {
  const base = baseUrl.replace(/\/+$/, '');

  async function req(method, path, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const token = getToken();
    let res;
    try {
      res = await fetchImpl(`${base}${path}`, {
        method,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      throw new OfflineError(err?.name === 'AbortError' ? 'Servidor não respondeu a tempo' : 'Sem conexão com o servidor');
    } finally {
      clearTimeout(timer);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, data?.erro ?? `Erro ${res.status}`, data?.detalhes);
    return data;
  }

  return {
    parear: (codigo) => req('POST', '/app/parear', { codigo }),
    catalogo: () => req('GET', '/app/catalogo'),
    push: (lote) => req('POST', '/app/sync/push', lote),
    pull: (desde) => req('GET', `/app/sync/pull?desde=${desde}`),
    health: () => req('GET', '/health'),
  };
}
