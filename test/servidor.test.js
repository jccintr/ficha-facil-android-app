import { normalizarUrl } from '../src/lib/servidor';

it('o endereço do build perde espaços e a barra do fim', () => {
  expect(normalizarUrl(' https://api.fichafacil.com.br/ ')).toBe('https://api.fichafacil.com.br');
  expect(normalizarUrl('http://192.168.0.10:3000//')).toBe('http://192.168.0.10:3000');
  expect(normalizarUrl(undefined)).toBe('');
});
