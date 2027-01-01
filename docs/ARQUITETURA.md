# Arquitetura do Sigo na nuvem

Como o Sigo está montado na AWS, como as partes se dividem e por que cada escolha mantém a conta no grátis. Para publicar, configurar e investigar no dia a dia, veja [DEPLOY.md](DEPLOY.md).

O código é o mesmo do computador. Na nuvem só mudam três coisas: quem entrega o site (S3 e CloudFront em vez do Express), onde o backend roda (Lambda em vez de um processo ligado) e onde os dados ficam (DynamoDB em vez do arquivo SQLite).

## Como está no ar hoje

![Arquitetura do Sigo na AWS: navegador, API Gateway, 3 Lambdas, DynamoDB, SES, SSM, CloudWatch Logs, S3, Budgets, o deploy pelo GitHub e o modelo de IA no PC do dono](img/arquitetura-aws.svg)

Conferido na conta em 31/12/2026. Mudou a infraestrutura? Atualize também esta imagem (`docs/img/arquitetura-aws.svg`, que se edita como texto).

## O desenho completo, com CloudFront

É o que a pilha monta com `EnableCdn=true`. Hoje ele está desligado ([por quê](#estado-hoje-26122026)).

```mermaid
flowchart LR
    user(["Navegador / PWA<br/>celular e computador"])

    subgraph aws["AWS · conta do Sigo · região sa-east-1 (São Paulo)"]
        cf["CloudFront<br/>HTTPS, cache do site"]

        subgraph s3["S3 · bucket da pilha (privado)"]
            site["site/<br/>app (index.html, sw.js, ícones)<br/>site/ai/ modelos de voz"]
            rel["releases/<br/>zip das Lambdas (14 dias)"]
        end

        apigw["API Gateway REST<br/>forja-api · estágio prod<br/>uma rota por módulo<br/>limite 20 req/s"]

        subgraph lambdas["Lambda · Node 22 · arm64 · fora de VPC"]
            app["forja-backend-app<br/>512 MB · 30 s<br/>todas as telas"]
            asst["forja-backend-assistant<br/>512 MB · 300 s · streaming<br/>assistente e lembretes"]
            voice["forja-backend-voice<br/>1024 MB · 60 s<br/>fonemas (eSpeak NG)"]
        end

        ddb[("DynamoDB<br/>forja-data<br/>uma tabela · provisionado 25/25")]
        ssm["SSM Parameter Store<br/>/forja/env/*<br/>segredos e configuração"]
        ses["SES<br/>e-mails da conta"]
        logs["CloudWatch Logs<br/>14 dias"]
        budget["AWS Budgets<br/>alerta acima de US$ 1"]
    end

    llm["PC do dono (fora da AWS)<br/>Qwen4-35B-A3B no Basalt<br/>por Tailscale Funnel, com senha"]

    user -- "HTTPS" --> cf
    cf -- "/* (site, /ai/*)" --> site
    cf -- "/api/*, /media/*<br/>+ cabeçalho X-Forja-Origin" --> apigw
    apigw -- "/api/assistant, /api/reminders" --> asst
    apigw -- "/api/voice" --> voice
    apigw -- "o resto" --> app
    app & asst & voice --> ddb
    app & asst & voice -.->|na partida| ssm
    app & asst & voice -.-> logs
    app -- "confirmar e-mail,<br/>esqueci a senha" --> ses
    asst -- "chat" --> llm
```

Em texto, para quem lê no terminal:

```
navegador --HTTPS--> CloudFront --+--> S3 site/                    app, ícones, modelos de voz (/ai/*)
                                  +--> API Gateway REST forja-api   /api/*, /media/*   (+ X-Forja-Origin)
                                         /api/assistant/*, /api/reminders/*  -> Lambda forja-backend-assistant --> Tailscale Funnel --> Qwen4 no PC do dono
                                         /api/voice/*                        -> Lambda forja-backend-voice
                                         o resto (uma rota por módulo)       -> Lambda forja-backend-app       --> SES (e-mails)
                                                                   |
                                                                   +--> DynamoDB forja-data   (dados)
                                                                   +--> SSM /forja/env/*      (configuração, lida na partida)
                                                                   +--> CloudWatch Logs       (14 dias)
```

## As peças

| Peça | Nome na AWS | Função | Onde está no repositório |
|---|---|---|---|
| CDN | CloudFront (distribuição "Sigo") | HTTPS, entrega o site com cache, manda `/api` e `/media` para a API com o cabeçalho secreto | `infra/forja.yml` (`Distribution`) |
| Site | S3, prefixo `site/` | o app (`frontend/dist`) e os modelos de voz (`site/ai/`) | `infra/deploy.sh` (passo 4), `infra/bootstrap.sh` (`MODELS=1`) |
| Pacotes | S3, prefixo `releases/` | o zip de cada versão das Lambdas, apagado depois de 14 dias | `infra/deploy.sh` (passo 2) |
| API | API Gateway REST `forja-api`, estágio `prod` | uma rota por módulo, cada uma ligada à Lambda daquele módulo, com resposta em streaming | `infra/api.ts` (gerado do catálogo `GET /api`) |
| Backend | Lambdas `forja-backend-app`, `-assistant`, `-voice` | o mesmo Express de sempre, dentro da Lambda | `backend/src/lambda.ts` |
| Dados | DynamoDB `forja-data` | os dados de cada pessoa, linha por linha | `backend/src/db/dynamo.ts` |
| Configuração | SSM `/forja/env/*` | chave da IA, segredo do CloudFront, remetente, endereço do site | `backend/src/lambda.ts` (`loadSettings`) |
| E-mail | SES | confirmar e-mail, esqueci a senha, trocar e-mail | `backend/src/http/mailer.ts` |
| Logs | CloudWatch `/aws/lambda/forja-backend-*` | uma linha por chamada: `[finance] POST /api/finance/entries 201 84ms` | `infra/forja.yml` (`*Logs`) |
| Deploy | IAM `forja-github-deploy` (OIDC) | o GitHub Actions entra na AWS sem chave guardada | `.github/workflows/deploy.yml`, `infra/forja.yml` (`GitHubRole`) |
| Alerta | AWS Budgets `forja-mensal` | e-mail se o gasto do mês passar de 50% de US$ 1, ou se a previsão passar de US$ 1 | `infra/forja.yml` (`Budget`) |

Toda a infraestrutura está num único arquivo de CloudFormation (`infra/forja.yml`, pilha `forja`). O que muda a cada versão (código das Lambdas, rotas da API, site) é publicado pelo `infra/deploy.sh`.

## Como o backend se divide

### Um nome por tela, em todas as peças

A tela `#/finance` chama `/api/finance/...`. No API Gateway essa é a rota `/api/finance`. No código é `backend/src/modules/finance/`, e nos logs aparece como `[finance]`. Assim, quem investiga um erro acha a mesma palavra em todo lugar.

As rotas do API Gateway não são escritas à mão. A cada deploy, `infra/api.ts` lê o catálogo de rotas do app e cria duas rotas para cada prefixo: `/api/<prefixo>` e `/api/<prefixo>/{proxy+}`. Módulo novo no código vira rota nova na AWS sem mexer na infraestrutura.

### Três Lambdas, divididas pelo jeito de rodar

As três têm **o mesmo código** (o mesmo zip). O API Gateway decide qual atende cada caminho:

| Lambda | Atende | Por que é separada |
|---|---|---|
| `forja-backend-app` | todos os outros módulos: `auth`, `core`, `profile`, `dashboard`, `checklist`, `diary`, `quests`, `vices`, `routine`, `challenges`, `channelings`, `egos`, `calendar`, `workouts`, `finance`, `goals`, `vision-board`, `videos`, `notes` e `/media` | chamadas rápidas. Ficar numa Lambda só a mantém "quente" enquanto a pessoa navega, e quase nunca há partida a frio |
| `forja-backend-assistant` | `assistant` (`/api/assistant`, `/api/reminders`) | espera a IA por vários segundos e responde em streaming (as palavras aparecem com fade). Precisa de até 300 s de tempo limite |
| `forja-backend-voice` | `voice` (`/api/voice`) | o eSpeak NG (GPL-3, só no servidor) é pesado para carregar. Separado, não deixa as outras telas lentas na partida |

Não há uma Lambda por tela: seriam 20 partidas a frio em vez de uma, e cada Lambda carregaria de novo os dados da pessoa, gastando a cota de leitura do DynamoDB.

### Dentro de uma Lambda

```mermaid
flowchart LR
    gw["API Gateway<br/>evento REST"] --> h["lambda.ts<br/>handler com streaming"]
    h -- "HTTP local<br/>127.0.0.1" --> ex["Express<br/>backend/src/http/app.ts"]
    ex --> mod["módulo da tela<br/>modules/finance/…"]
    mod --> sq[("SQLite em memória<br/>dados de uma pessoa")]
    sq <-- "carrega / grava<br/>db/dynamo.ts" --> ddb[("DynamoDB")]
```

- `backend/src/lambda.ts` sobe o Express numa porta local na primeira chamada e repassa cada evento do API Gateway como requisição HTTP. A resposta volta em streaming, e por isso o assistente consegue mandar o texto aos poucos.
- Na partida, tudo o que está em `/forja/env/` no SSM vira variável de ambiente. Os segredos nunca ficam no código nem na configuração da Lambda.
- Com o CDN, o app só aceita chamadas que trazem o cabeçalho `X-Forja-Origin` com o segredo que o CloudFront põe (`backend/src/http/app.ts`, liga com `FORJA_VIA_CDN=1`). Quem chama o API Gateway direto recebe 403 (só o `/api/health` fica livre, para a conferência do deploy).
- Sem o CDN (`EnableCdn=false`), o API Gateway é a porta de entrada: a Lambda do app entrega também o site (vai no pacote, em `backend/site`), em `.../prod/`. Por isso o app monta os caminhos a partir do endereço da página (`BASE_PATH` em `frontend/src/app/core/base-path.ts`, caminhos relativos no manifest e no service worker), e `/ai` responde com redirecionamento para a origem dos modelos.

## Os dados: SQLite em memória, DynamoDB como disco

O app é relacional (chaves estrangeiras, JOINs, transações) e continua sendo. Dentro da Lambda roda o mesmo SQLite, em memória, só com os dados de uma pessoa. O DynamoDB guarda esses dados entre uma chamada e outra.

```mermaid
sequenceDiagram
    autonumber
    participant N as Navegador
    participant L as Lambda (Express + SQLite em memória)
    participant D as DynamoDB forja-data

    N->>L: POST /api/finance/entries (token)
    L->>D: GetItem T#hash do token → de quem é
    L->>D: GetItem U#pessoa / #meta → versão (ver)
    alt a Lambda já tem essa versão em memória
        Note over L: usa o SQLite que ficou da chamada anterior
    else versão nova ou Lambda nova
        L->>D: Query pk = U#pessoa → todas as linhas
        Note over L: monta o SQLite em memória
    end
    Note over L: roda o módulo de sempre<br/>triggers anotam as linhas que mudaram
    L->>D: TransactWrite só das linhas mudadas<br/>+ ver+1 (exige a versão lida)
    alt outra aba gravou no meio
        D-->>L: conflito
        Note over L: recarrega e repete sozinho
    end
    L-->>N: 201 { data, effects }
```

### Uma tabela só, com chaves por tipo

| `pk` | `sk` | O quê |
|---|---|---|
| `U#<pessoa>` | `<tabela>#<rowid>` | uma linha de uma tabela do app (atributo `d` = a linha em JSON) |
| `U#<pessoa>` | `<tabela>#<rowid>~<i>` | parte `i` de uma linha com mais de 350 KB (uma imagem grande) |
| `U#<pessoa>` | `#meta` | versão dos dados (`ver`), sobe 1 a cada gravação |
| `E#<email>` | `#` | e-mail → pessoa (login, cadastro, esqueci a senha) |
| `T#<hash>` | `#` | token → pessoa (sessão, token de API, link de e-mail). Só o hash é guardado |
| `M#<id>` | `#` | imagem → pessoa (`GET /media/:id`) |

Por que funciona: os dados de uma pessoa nunca se misturam com os de outra, e são pequenos (hoje, menos de 1 MB por pessoa). Os limites desse desenho, e o que fazer se forem atingidos, estão no fim deste documento.

## Como o código chega lá

```mermaid
flowchart LR
    dev["branch + PR"] --> main["merge na main"]
    main --> gha["GitHub Actions<br/>deploy.yml"]
    gha --> smoke["smoke da API<br/>(banco de teste, sem IA)"]
    smoke -- "passou" --> oidc["token OIDC do GitHub<br/>→ STS → forja-github-deploy"]
    oidc --> d1["1. gera o frontend"]
    d1 --> d2["2. zip das Lambdas<br/>→ S3 releases/<br/>→ troca o código das 3"]
    d2 --> d3["3. rotas da API<br/>(infra/api.ts) → estágio prod"]
    d3 --> d4["4. site → S3 site/<br/>+ limpa o cache do CloudFront"]
    d4 --> d5["5. confere /api/health"]
```

- O GitHub não guarda chave da AWS. Ele troca um token de curta duração pela função `forja-github-deploy`, que só aceita a branch `main` deste repositório e só pode fazer os cinco passos acima (gravar em `site/` e `releases/`, trocar o código das 3 Lambdas, atualizar a `forja-api` e limpar o cache).
- Mudar a infraestrutura (o `infra/forja.yml`) não passa pelo GitHub: é o `infra/bootstrap.sh`, rodado com credenciais de administrador.

## Custo zero: as decisões

A conta está no plano pago, **sem créditos e sem a cota de 12 meses**. Só vale o que a AWS dá de graça para sempre ("Always Free"). Cada escolha abaixo existe para ficar dentro disso.

### O que é grátis para sempre e quanto usamos

| Serviço | Grátis para sempre | Uso de 2 pessoas |
|---|---|---|
| Lambda | 1 milhão de chamadas e 400 mil GB-s por mês | algumas dezenas de milhares de chamadas |
| DynamoDB | 25 GB, 25 leituras e 25 escritas por segundo (provisionado) | menos de 1 MB |
| CloudFront | 1 TB de saída, 10 milhões de requisições e 1.000 caminhos de invalidação por mês | alguns GB, 1 invalidação por deploy |
| CloudWatch Logs | 5 GB por mês | poucos MB |
| Saída para a internet | 100 GB por mês (fora do CloudFront) | quase nada |
| SSM Parameter Store | parâmetros padrão; `SecureString` com a chave gerenciada pela AWS | 6 parâmetros |
| IAM, OIDC, CloudFormation, Budgets | sem cobrança | — |

### O que custa centavos (e foi aceito)

| Item | Preço | Estimativa |
|---|---|---|
| API Gateway REST | US$ 4,25 por milhão de chamadas em São Paulo (a cota grátis é só de 12 meses) | ~10 a 20 mil chamadas: **~US$ 0,05/mês** |
| S3 | ~US$ 0,04 por GB por mês em São Paulo | ~1,1 GB (app + modelos de voz): **~US$ 0,05/mês** |
| SES | US$ 0,10 por mil e-mails | poucos e-mails: **~US$ 0,00** |
| IA | fora da AWS | no PC do dono: só a energia. Pelo OpenRouter (reserva): por mensagem |

### As decisões, uma a uma

| Decisão | Por quê | Alternativa recusada |
|---|---|---|
| **Lambda, nada ligado o tempo todo** | cobra por chamada. Parada, custa zero | EC2 ou Fargate: cobram cada hora ligados, mais o IPv4 público (US$ 0,005/h) |
| **Lambda fora de VPC** | chega ao DynamoDB, ao SES, ao SSM e à internet (o servidor do modelo) sem nada no meio | VPC privada: exigiria NAT Gateway (~US$ 35/mês) ou endpoints pagos |
| **Lambdas em arm64** | 20% mais barato por GB-s, então a cota grátis rende mais | x86 |
| **3 Lambdas por perfil, não uma por tela** | menos partidas a frio e cada pessoa é carregada uma vez só por Lambda, poupando a cota do DynamoDB | 20 Lambdas |
| **DynamoDB em modo provisionado 25/25, sem auto-scaling** | os 25/25 são o grátis da conta. No limite o DynamoDB recusa o excesso, e o app espera e tenta de novo: fica lento, mas não cobra | on-demand: cobra cada leitura e escrita, sem teto |
| **Uma tabela só, sem índices secundários** | a cota de 25/25 é da conta inteira, somando todas as tabelas e índices. Uma segunda tabela ou um índice dividiria a cota | uma tabela por tipo de dado, GSIs |
| **SQLite em memória por pessoa** | mantém o app relacional sem banco relacional pago, e lê tudo numa Query só | RDS ou Aurora (Postgres): ~US$ 15 a 50/mês no mínimo |
| **Grava só as linhas que mudaram** | cada chamada gasta poucas escritas da cota de 25/s | regravar os dados inteiros |
| **Cache em memória com número de versão** | a maioria das chamadas lê só 2 itens (token e versão), não os dados todos | carregar tudo a cada chamada |
| **API Gateway REST** (decisão do dono) | tem streaming de resposta e tempo limite longo, que o assistente precisa. Custa ~US$ 0,05/mês, aceito em troca de rotas visíveis por módulo no console | HTTP API (sem streaming e corta em 30 s); Function URL da Lambda direto no CloudFront (grátis, mas sem as rotas por módulo) |
| **API REGIONAL atrás do CloudFront** | um CDN só, o nosso | API "edge-optimized", que põe outro CloudFront escondido na frente |
| **Limite de 20 chamadas/s (pico 40) na API** | um robô ou um erro em laço não gera milhões de chamadas | sem limite |
| **CloudFront na frente de tudo** | HTTPS de graça, cache do site perto da pessoa, e a saída para a internet entra no 1 TB grátis | site direto do S3 (sem HTTPS, e a saída do S3 é paga) |
| **Cache longo nos modelos de voz** (`immutable`, 1 ano) | os ~1 GB de modelos baixam uma vez por aparelho | baixar de novo a cada visita |
| **Uma invalidação `/*` por deploy** | conta como 1 caminho dos 1.000 grátis por mês | invalidar arquivo por arquivo |
| **Logs guardados por 14 dias** | o volume não se acumula além dos 5 GB grátis | guardar para sempre (o padrão) |
| **S3: versões das Lambdas apagadas em 14 dias, uploads incompletos em 2** | o bucket não cresce sozinho | guardar todas as versões |
| **Sem backup contínuo do DynamoDB (PITR)** | é pago. O backup é Exportar/Importar no app, em JSON. A tabela tem proteção contra exclusão e fica mesmo se a pilha for apagada | PITR ou AWS Backup |
| **Segredos no SSM Parameter Store** | parâmetros padrão são grátis | Secrets Manager (US$ 0,40 por segredo por mês) |
| **E-mail pelo SES** | centavos por mil, sem mensalidade | serviço de e-mail externo com plano mensal |
| **Deploy pelo GitHub Actions com OIDC** | os minutos do Actions são grátis, e não há usuário IAM com chave para vazar | CodePipeline/CodeBuild (pagos), chave de acesso guardada no GitHub |
| **Alerta de gasto acima de US$ 1** | se algo escapar, o dono sabe no mesmo mês | descobrir na fatura |
| **Região sa-east-1 (São Paulo)** | perto das pessoas que usam. É mais cara que a Virgínia, mas aqui os valores são centavos | us-east-1 |

### O que não pode entrar (e quanto custaria)

Estas peças quebrariam o custo zero. Não as use sem decisão do dono:

- EC2, Fargate, App Runner: cobram por hora ligados;
- RDS, Aurora, ElastiCache: banco ligado o tempo todo;
- NAT Gateway: ~US$ 35/mês só por existir;
- Application Load Balancer: ~US$ 20/mês;
- DynamoDB on-demand, uma segunda tabela ou um índice secundário (veja acima);
- API Gateway HTTP: sem streaming e limite de 30 s (decisão do dono: REST);
- Secrets Manager, KMS com chave própria, PITR do DynamoDB.

### Riscos que ainda existem

- **Chamadas sem o segredo também contam.** O app recusa quem chama o API Gateway direto, mas o API Gateway e a Lambda já foram acionados e cobram. O limite de 20/s e o alerta de US$ 1 seguram isso.
- **O assistente segura a Lambda enquanto a IA pensa.** Uma resposta de 20 s usa 10 GB-s. Os 400 mil GB-s grátis dão para ~40 mil respostas assim por mês, longe do uso de 2 pessoas.
- **A IA depende do PC do dono.** Desligado ou suspenso, o Sigo fica só com o cérebro local. Pelo OpenRouter (reserva), a cobrança é por mensagem e não entra no alerta de gasto da AWS.
- **O servidor do modelo tem endereço público** (Tailscale Funnel). Quem o protege é a senha do proxy: vazou, troque no PC e em `/forja/env/FORJA_LLM_KEY`.

## Segurança

- **Bucket privado:** só o CloudFront lê `site/` (Origin Access Control), e só por HTTPS.
- **Segredo entre CloudFront e API:** o cabeçalho `X-Forja-Origin` fica no SSM e no CloudFront, nunca no navegador. `npm run nuvem` faz o mesmo papel no computador.
- **Permissões mínimas:** a função das Lambdas só lê e grava a `forja-data`, lê `/forja/env/*`, envia e-mail e escreve os próprios logs. A função do deploy só faz os cinco passos.
- **Tokens com hash:** no DynamoDB só ficam os hashes (`T#<hash>`), nunca o token.
- **Dados criptografados em repouso:** o S3 usa AES-256, e o DynamoDB criptografa por padrão.

## Limites deste desenho

Funciona porque os dados de cada pessoa são pequenos e separados. Ele deixa de servir se:

- surgirem recursos entre pessoas (meta compartilhada, ranking), porque cada chamada só enxerga uma pessoa;
- os dados de uma pessoa passarem de dezenas de MB (a carga inicial fica lenta);
- muitas pessoas usarem ao mesmo tempo e passarem de 25 escritas por segundo.

Nesses casos o caminho é um Postgres gerenciado (RDS ou Aurora), que custa. É uma decisão do dono, não um ajuste.

## Estado hoje (26/12/2026)

- **A IA roda no PC do dono** desde 25/12, no lugar do OpenRouter ([servidor do modelo](../AGENTS.md#servidor-do-modelo-llm-local)).
- No ar: pilha `forja` em `sa-east-1`, com as 3 Lambdas, a `forja-api`, a `forja-data` e o deploy automático pelo GitHub.
- **Sem CloudFront.** Em 14/12 o suporte negou liberar o CloudFront: conta nova, pouco uso, pedem histórico de cobrança paga antes de um novo pedido. A pilha roda com `CDN=false`, e o site vem do próprio API Gateway (`ApiUrl` + `/`, saída `SiteUrl` da pilha). Custa as chamadas do API Gateway REST (centavos por mês neste volume).
- Se um dia liberarem: rodar o bootstrap de novo sem `CDN=false` e com `MODELS=1` ([DEPLOY.md](DEPLOY.md#publicar)).
- O SES está em sandbox e só envia para endereços verificados.
