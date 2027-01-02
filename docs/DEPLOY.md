# O Sigo na AWS

Como o Sigo roda na nuvem, quanto custa (quase nada) e como publicar e investigar. O código é o mesmo do computador: só muda onde ficam os dados. Os desenhos de cada peça e o porquê de cada decisão de custo estão em [ARQUITETURA.md](ARQUITETURA.md).

## O desenho

```
navegador --HTTPS--> CloudFront --+--> S3 (site/)                    o app, ícones e modelos de voz (/ai/*)
                                  +--> API Gateway REST "forja-api"   /api/*, /media/*
                                          /api/assistant/*, /api/reminders/*  -> Lambda forja-backend-assistant
                                          /api/voice/*                        -> Lambda forja-backend-voice
                                          o resto (uma rota por módulo)       -> Lambda forja-backend-app
                                                                |
                                                                +--> DynamoDB forja-data (uma tabela)
                                                                +--> SES (e-mails da conta)
                                                                +--> SSM Parameter Store (/forja/env/*: segredos e configuração)
```

- **Um nome por tela em todas as peças.** A tela `#/finance` chama `/api/finance/...`, que no API Gateway é a rota `/api/finance` (ligada à Lambda do módulo), no código é `backend/src/modules/finance/` e nos logs aparece como `[finance] POST /api/finance/entries 201 84ms`.
- **As 3 Lambdas têm o mesmo código** (`backend/src/lambda.ts`). O API Gateway decide qual atende cada rota (`infra/api.ts`, gerado do catálogo `GET /api` a cada deploy). A divisão é por perfil: o assistente demora e responde em streaming, a voz é pesada para ligar, e o resto fica numa Lambda só para continuar "quente" enquanto você navega.
- **O banco.** O app é relacional (40 chaves estrangeiras, JOINs, transações) e continua sendo: dentro da Lambda roda o mesmo SQLite, em memória, com os dados de uma pessoa. O DynamoDB é o disco onde esses dados ficam entre uma chamada e outra (`backend/src/db/dynamo.ts`):
  1. a chamada chega; pelo token (ou e-mail, ou link) descobre de quem é;
  2. lê no DynamoDB a versão dos dados da pessoa (1 leitura). Se a Lambda já tem essa versão em memória, usa; senão carrega tudo (os seus dados hoje: ~1.600 linhas, menos de 1 MB, menos de 1 s);
  3. roda o código de sempre;
  4. triggers anotaram as linhas que mudaram, e só elas são gravadas, numa transação que exige a versão lida. Se outra aba gravou no meio, a chamada recarrega e repete sozinha.

  As imagens e anexos (avatar, fundo, vision board, fotos para a IA) ficam fora dessa carga: os bytes vão em itens próprios (`B#<pessoa>#<id>`) e só são lidos quando alguém abre aquela imagem (`fill()` / `loadMedia()`). Antes, com fotos dentro dos dados da pessoa, cada Lambda nova lia ~5 MB, gastava a cota grátis de leitura (25/s) e passava dos 30 s: o login ficava girando e caía em erro 500. Dados gravados antes dessa mudança passam para o formato novo com `AWS_REGION=sa-east-1 node backend/scripts/dynamo-imagens.ts` (uma vez; rodar de novo não muda nada).

  Funciona bem porque os dados de uma pessoa nunca se misturam com os de outra e são pequenos. Se um dia houver recursos entre pessoas (meta compartilhada, ranking) ou dados de dezenas de MB por pessoa, o caminho é um Postgres (RDS ou Aurora), que custa.

## Custos

A conta está no plano pago, sem créditos e sem a cota de 12 meses. O desenho usa só o que é grátis para sempre:

| Serviço | Grátis para sempre | Uso de 2 pessoas |
|---|---|---|
| Lambda | 1 milhão de chamadas e 400 mil GB-s por mês | algumas dezenas de milhares |
| DynamoDB | 25 GB e 25 leituras + 25 escritas por segundo (modo provisionado) | menos de 1 MB |
| CloudFront | 1 TB e 10 milhões de requisições por mês | alguns GB |
| CloudWatch Logs | 5 GB por mês (logs guardados por 14 dias) | poucos MB |
| SSM Parameter Store | parâmetros padrão | 7 parâmetros |

O que custa centavos:

- **API Gateway REST:** US$ 4,25 por milhão de chamadas em São Paulo. ~10 a 20 mil chamadas por mês: **~US$ 0,05**.
- **S3:** ~1,1 GB (o app e os modelos de voz): **~US$ 0,05** por mês.
- **SES:** US$ 0,10 por mil e-mails.
- **IA:** fora da AWS, no PC do dono (só a energia). Pelo OpenRouter, a reserva, a cobrança é por mensagem.

Proteções para não haver surpresa:

- o DynamoDB fica em **modo provisionado 25/25** sem auto-scaling: passou do limite, fica lento e tenta de novo, mas não cobra. Não troque para on-demand e não crie outras tabelas (a cota é da conta, não de cada tabela);
- o API Gateway limita a 20 chamadas por segundo (40 de pico) na API toda;
- alerta de gasto acima de US$ 1 no mês (`ALERT_EMAIL` no bootstrap).

## Publicar

### A primeira vez (bootstrap)

Precisa de credenciais de administrador da conta só nesta etapa.

```bash
MAIL_FROM='Sigo <voce@email.com>' ALERT_EMAIL=voce@email.com MODELS=1 bash infra/bootstrap.sh
```

Ele cria a pilha `forja` (CloudFormation, `infra/forja.yml`), guarda a configuração no SSM, pede ao SES para verificar o remetente, envia os modelos de voz (`MODELS=1`, de `backend/data/ai`), grava no GitHub a variável `AWS_ROLE_ARN` e faz o primeiro deploy. Pode rodar de novo à vontade.

**Conta nova e o CloudFront.** A AWS só deixa uma conta nova criar CloudFront depois que o suporte libera. Enquanto isso, rode com `CDN=false`: sobem o banco, as Lambdas e o API Gateway, e o site vem do próprio API Gateway em `https://<id>.execute-api.<região>.amazonaws.com/prod/` (a Lambda do app entrega a página; o app usa caminhos relativos ao `/prod/`, e os modelos de voz em `/ai` são redirecionados para a origem, Hugging Face e jsDelivr, na revisão fixada). O cabeçalho secreto não é exigido nesse modo (`FORJA_VIA_CDN=0`). Para liberar, abra um chamado grátis em Support Center → Create case → **Account and billing** → "Account" e peça: *"Please verify my account so I can create CloudFront distributions. Error: Your account must be verified before you can add new CloudFront resources."* Quando responderem, rode o bootstrap de novo sem `CDN=false`.

### Depois: a cada push na main

`.github/workflows/deploy.yml` roda o smoke (300 chamadas contra um banco de teste) e, se passar, `infra/deploy.sh`:

1. gera o frontend (`npm run build`: confere os tipos e monta o Angular e os workers de voz);
2. junta o TypeScript do backend num arquivo só (`lambda.mjs`, com o esbuild), empacota para as Lambdas (o `better-sqlite3` já traz o binário pronto para Linux, nada é compilado) e troca o código das 3;
3. gera as rotas do API Gateway a partir do catálogo e publica no estágio `prod`;
4. envia o site para o S3 (o que tem hash no nome fica um ano em cache; as páginas são conferidas sempre) e limpa o cache do CloudFront;
5. confere `/api/health`.

O GitHub entra na AWS sem chave guardada: troca um token de curta duração pela função `forja-github-deploy` (OIDC), que só aceita a branch `main` deste repositório e só pode fazer essas cinco coisas.

Para publicar da sua máquina: credenciais AWS no ambiente e `bash infra/deploy.sh`.

### Configuração e segredos

Tudo em `/forja/env/` no SSM Parameter Store vira variável de ambiente das Lambdas na partida. Para mudar, grave e espere a próxima partida (ou publique de novo):

```bash
aws ssm put-parameter --name /forja/env/FORJA_LLM_KEY --type SecureString --value '<chave do OpenRouter>' --overwrite
```

| Parâmetro | O quê |
|---|---|
| `FORJA_ORIGIN_SECRET` | segredo que o CloudFront manda à API; sem ele a API recusa (criado pelo bootstrap) |
| `FORJA_PUBLIC_URL` | endereço do site: vai nos links dos e-mails, e a biometria fica presa a ele (mudou o endereço, cada pessoa cadastra de novo) |
| `FORJA_APP_COMPANION_URL`, `FORJA_APP_TEACHER_URL` | endereços do Sigo Companion e do Teacher, com a barra no fim: é o que os põe em **… → Extensões** e deixa entrar com a conta do Sigo |
| `FORJA_MAIL_FROM` | remetente dos e-mails (verificado no SES). Sem ele, cadastro não pede confirmação e "esqueci a senha" fica desligado |
| `FORJA_AI` | `on` liga a IA do assistente. Sem ele, o Sigo não usa as de baixo, mas o Teacher usa: não apague |
| `FORJA_LLM_KEY` | a IA do assistente: a senha do servidor do modelo ou a chave do OpenRouter |
| `FORJA_LLM_URL`, `FORJA_LLM_MODEL`, `FORJA_LLM_REASONING` | outro servidor de IA, o modelo e quanto ele pensa antes de responder (`low` por padrão) |

**SES em sandbox.** Toda conta começa em sandbox: só envia para endereços verificados. Para duas pessoas, basta verificar os dois e-mails (`SES_VERIFY="voce@x.com mae@y.com"` no bootstrap; cada um clica no link que a AWS manda). Para qualquer pessoa, peça a saída do sandbox no console do SES (Account dashboard → Request production access).

## Investigar

| Quero ver | Onde |
|---|---|
| uma chamada que deu erro | CloudWatch → Log groups → `/aws/lambda/forja-backend-app` (ou `-assistant`, `-voice`). Procure por `[finance]` ou pelo caminho |
| quais rotas existem e para qual Lambda vão | API Gateway → `forja-api` → Resources (cada rota diz o módulo no resumo) |
| os dados de uma pessoa | DynamoDB → `forja-data` → Explore items → Query: `pk = U#<id da pessoa>` |
| só um tipo de dado | o mesmo, com `sk begins with finance_entries#` (ou `habits#`, `notes#`… o nome é o da tabela no código) |
| de quem é um e-mail | Query `pk = E#voce@email.com` (o atributo `uid` é o id) |
| a versão dos dados | item `pk = U#<id>`, `sk = #meta` (`ver` sobe 1 a cada gravação) |

No DynamoDB, cada item é uma linha de uma tabela do app: `sk = <tabela>#<rowid>`, e o atributo `d` é a linha em JSON. Linha com mais de 350 KB (uma imagem grande) vai em partes: `<tabela>#<rowid>~1`, `~2`…

### Usar o app daqui com o backend da nuvem

`npm run nuvem` (com credenciais AWS no ambiente) abre o app em http://localhost:3100: o site sai deste computador, e `/api` e `/media` vão para o API Gateway com o cabeçalho secreto que normalmente o CloudFront põe (o segredo não chega ao navegador). Os dados são os de verdade, da nuvem. Serve para testar antes do CloudFront existir e para depurar o frontend contra a nuvem.

### Testar o modo dynamo no computador

Com credenciais AWS no ambiente e uma tabela de teste (crie em modo on-demand e apague depois):

```bash
aws dynamodb create-table --table-name forja-data-teste --billing-mode PAY_PER_REQUEST \
  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE
cd backend && PORT=3079 FORJA_STORE=dynamo FORJA_TABLE=forja-data-teste FORJA_LLM_KEY= node src/server.ts
node test/smoke.ts http://127.0.0.1:3079
aws dynamodb delete-table --table-name forja-data-teste
```

## Backup

- **Exportar** no app (Perfil → Seus dados, ou `GET /api/export`) baixa tudo em JSON, e Importar restaura. É o backup que não custa nada.
- O backup contínuo do DynamoDB (PITR) é pago e fica desligado. A tabela tem proteção contra exclusão e fica mesmo se a pilha for apagada.

## Levar os seus dados do computador para a nuvem

1. No app do computador: Perfil → Seus dados → Exportar (baixa o JSON).
2. No app na nuvem: crie a conta (mesmo e-mail), confirme o e-mail e, em Perfil → Seus dados, Importar o JSON.
