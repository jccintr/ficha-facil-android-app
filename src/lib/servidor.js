/**
 * Endereço da API, gravado no app na hora do build: o Expo troca `process.env.EXPO_PUBLIC_API_URL` pelo valor do
 * `app/.env` (desenvolvimento) ou do `app/.env.production` (APK de release). Precisa ser escrito exatamente assim,
 * sem desestruturar o process.env, senão o Expo não substitui.
 */
export const normalizarUrl = (url) => String(url ?? '').trim().replace(/\/+$/, '');

export const API_URL = normalizarUrl(process.env.EXPO_PUBLIC_API_URL);

export const SEM_SERVIDOR = 'Este app foi compilado sem o endereço do servidor. Defina EXPO_PUBLIC_API_URL no app/.env e gere o app de novo.';
