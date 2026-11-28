# Ficha Fácil — App de operação (Android)

App do caixa e do balcão (o modo vem do cadastro do aparelho no painel). Expo SDK 54 + React Native 0.81, JavaScript, Expo Router.
Funciona **offline**: toda venda é gravada no SQLite do aparelho e vai para a API quando houver rede.

## O que já faz (modo Caixa)

- Pareamento com o código de 6 dígitos gerado no painel (o endereço do servidor vem no build, ver abaixo)
- Login do operador por PIN (conferido offline)
- Abertura de caixa com fundo de troco
- Venda por setor, com ficha **individual** ou **única** por item; itens de preparo sempre individuais com **canhoto**
- Pagamento em dinheiro (com troco), Pix, débito, crédito ou misto
- Impressão das fichas em impressora térmica Bluetooth 58 mm (ESC/POS), com QR assinado quando o evento usa QR
- Últimas vendas: imprimir a ficha que falhou, **2ª via** e **cancelamento** com PIN de supervisor
- Sangria e suprimento
- Fechamento cego com comprovante impresso
- Sincronização automática (a cada 30 s, ao voltar para o app e depois de cada operação), com tela de pendências e recusas
- Impressora simulada (mostra a ficha na tela) para testar sem impressora
- **Modo treino**: quando o evento está em treino (ligado no painel), as fichas saem com "TREINO - SEM VALOR" em cima
  e "FICHA DE TREINO" embaixo, a tela de venda mostra quantas das 15 fichas já foram usadas e a venda que passaria do
  limite é barrada no próprio aparelho, mesmo sem internet (a API também recusa a 16ª ficha)

## O que já faz (modo Balcão)

- Login do operador por PIN ("Quem está no balcão?")
- **Câmera contínua** lendo o QR da ficha, com lanterna para festa à noite
- Resultado em **tela cheia** por alguns segundos (um toque fecha antes), com vibração diferente para entregue e recusada:
  - verde **Pode entregar**, com os itens e as quantidades em letra grande
  - vermelho **Ficha já utilizada** (com a hora e onde: neste balcão ou no nome do outro aparelho),
    **cancelada no caixa**, **não reconhecida** (assinatura errada ou texto qualquer) ou **de outro evento**
  - amarelo **ficha de outro setor** ("Esta ficha é de Bebidas. Este balcão entrega Lanches."). Balcão sem setores atende todos
- Ficha retirada **inteira** (sem baixa parcial), decidida no aparelho **sem internet** e gravada numa transação
  (duas leituras seguidas da mesma ficha não passam as duas). A mesma ficha parada na frente da câmera não é relida por 8 s
- **Digitar código** (`L2-027`, aceita `l2-27`) quando o QR não lê: confere tudo menos os itens, que ficam no papel
- **Histórico** das leituras com filtro de entregues e recusadas, e contadores na tela principal
- Sincroniza a cada **10 s** e depois de cada leitura: recebe as baixas e os cancelamentos dos outros aparelhos e envia as suas
  (as recusadas com código também vão, para a auditoria). Se dois balcões sem rede entregarem a mesma ficha,
  a API marca a baixa duplicada e o painel mostra o alerta


O app usa código nativo (Bluetooth e câmera), então **não roda no Expo Go** — precisa de development build.

### Endereço da API (vem no build)

O endereço do servidor **não é digitado no celular**: ele é gravado no app na hora do build, pela variável
`EXPO_PUBLIC_API_URL` (veja `.env.example`).

| Arquivo | Usado em | Exemplo |
|---|---|---|
| `app/.env` | `npm start` e `npm run android` (desenvolvimento) | `EXPO_PUBLIC_API_URL=http://192.168.0.10:3000` (IP do PC na mesma Wi-Fi) |
| `app/.env.production` | `npm run android:release` (APK de release) | `EXPO_PUBLIC_API_URL=https://api.fichafacil.com.br` |

- Mudou o `.env`? Pare e rode de novo o `npm start` (use `npx expo start --clear` se o valor antigo continuar) e recarregue o app.
- O APK de release guarda o endereço de quando foi gerado: trocou o servidor, gere o APK de novo.
- A tela de configurar e a de sincronização mostram qual servidor está no build; app gerado sem a variável avisa e não pareia.
- Não coloque segredo em variável `EXPO_PUBLIC_`: ela fica legível dentro do app.

```bash
cp .env.example .env     # e ajuste o IP do seu PC
npm install
npm run android          # compila e instala o development build no celular/emulador (expo run:android)
npm start                # depois, só o Metro: abre o app já instalado
```

Para um APK de teste sem Metro: `npm run android:release`.

Requisitos: Android Studio com SDK do Android (o `expo run:android` usa o Gradle local) e um celular com Android 8+.

### Primeiro uso

1. Na API: `npm run seed:demo` — mostra os códigos de pareamento.
2. No app: o código do **Caixa 1** (o servidor é o do `app/.env`).
3. PIN: Ana `1111`, Caio `2222`, Bia (supervisora) `9999`.
4. Menu › Impressora: escolha a impressora (pareie antes nas configurações de Bluetooth do Android) ou a **simulada**.
5. Balcão: pareie outro celular com o código do **Balcão Lanches** ou do **Balcão Bebidas e Doces** e leia as fichas impressas no caixa.

## Impressora

- Bluetooth **Classic** (SPP), 58 mm, ESC/POS — o padrão das impressoras térmicas portáteis baratas.
- Os comandos ESC/POS são gerados em JavaScript (`src/print/escpos.js`); o módulo nativo próprio
  (`modules/bt-printer`, Kotlin) só lista as impressoras pareadas, conecta e envia os bytes.
- O texto sai **sem acento** (convertido para ASCII), porque a tabela de caracteres varia de impressora para impressora.
- O QR usa o comando nativo da impressora (`GS ( k`). Impressoras muito antigas sem esse comando imprimem lixo no lugar do QR:
  nesse caso, desligue o QR no evento.
- "Cortar o papel" só para impressoras com guilhotina; sem ela, as fichas saem separadas por uma linha para destacar.

## Testes

```bash
npm test
npm run coverage
```

- `src/domain`, `src/print`, `src/data` e `src/sync` (regras, ESC/POS, banco local e sincronização): **100%** de cobertura exigida.
  O banco local é testado com SQLite de verdade (sql.js, WebAssembly — não compila nada) por trás de um adaptador com a API do expo-sqlite.
- `test/telas.test.js`: teste de fumaça de todas as telas.
- `test/app-state.test.js`: fluxo completo do estado do app (parear → vender → imprimir → sincronizar → fechar).
- O módulo Kotlin não tem teste automatizado: ele é validado no aparelho, com a página de teste da impressora.

## Estrutura

```
modules/bt-printer/     módulo nativo (Kotlin) da impressora Bluetooth
src/app/                telas (Expo Router)
src/state/app.js        estado do app: banco, API, sincronização, impressora, ações do caixa
src/domain/             regras puras: carrinho, venda/fichas, pagamento, caixa, QR, dinheiro
src/print/              ESC/POS, layout das fichas e comprovantes, impressora (real ou simulada)
src/data/               banco local (SQLite) e cliente da API
src/sync/               envio da fila e recebimento do feed
src/ui/                 componentes
test/                   testes (Jest)
```
