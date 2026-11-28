// as fichas mostram a hora local do aparelho; os testes rodam no fuso de Brasília
module.exports = () => {
  process.env.TZ = 'America/Sao_Paulo';
};
