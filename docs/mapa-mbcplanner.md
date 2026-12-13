# Mapa do MBCplanner

Dec 12, 2026 · @Someone

## Visão geral

O MBCplanner é um app web de "gerenciamento de vida integral" vendido como complemento do curso Nathan MBC. Ele transforma disciplina pessoal num jogo: quase toda ação dá ou tira XP, e o XP sobe níveis, faixas e prestígio.

Tudo gira em torno de **5 pilares**, que aparecem no login, no onboarding e nos Termos:

| Pilar | O que agrupa | Telas principais |
| --- | --- | --- |
| O Básico | Checklist de hábitos + rastreador de vícios | /checklist, /vicios |
| Segundo Cérebro | Diário, gratidão, "lores" de vida | /diario |
| Quests | Metas e desafios fora da zona de conforto | /quests, /desafios |
| Canalização | Transformar um impulso em ação (respiração guiada) | /canalizacao |
| Alter Egos | Alfredo (lado disciplinado) vs Beto (lado impulsivo) | /alter-egos |

Por cima dos pilares há módulos de apoio que não contam como pilar: Rotina semanal, Treinos, Finanças e Calendário macro.

**Stack observada:** Next.js com App Router e Turbopack no frontend, hospedado na Vercel; Supabase (Postgres + storage, região São Paulo) como banco; Resend para emails; Hubla e Digital Manager Guru validam a compra; Sentry monitora erros. Login sem senha: link mágico + código de 6 dígitos por email, válidos por 15 minutos, no máximo 3 envios.

## Navegação e arquitetura de informação

A navegação muda conforme o tamanho da tela, mas a hierarquia é a mesma: 5 telas de uso diário sempre à mão, o resto escondido em "Mais", e a **Canalização como botão de emergência** sempre visível.

- **Desktop (barra lateral):** logo → Início · botão Canalizar ("4 passos pra vontade passar") · Início, Checklist, Diário, Quests, Vícios, Rotina · "Mais telas" · Perfil + avatar com nível no rodapé.
- **Celular (barra inferior):** Início · Checklist · **Canalizar** (botão central em destaque) · Diário · Mais.
- **Menu "Mais":** Treinos, Desafios, Finanças, Calendário, Canalização, Alter Egos; depois Rever o tour, Conheça o app, Instalar no celular (é um PWA) e Sair da conta.
- **Fora do menu:** /perfil (pelo avatar), /suporte, /termos, /privacidade, /onboarding (primeiro acesso) e /login.
- **Rotas antigas:** /metas e /side-quests redirecionam para /quests, sinal de que "Metas" e "Side quests" foram fundidas em Quests.

Cada tela abre com o mesmo cabeçalho: um rótulo pequeno em caixa alta com o contexto do dia, um título curto e imperativo, e um botão "?" de dicas. Na primeira visita, um tour em cartões ("Dica 1 de 4") explica a tela.

## Telas, uma a uma

São 14 telas de app e 4 páginas públicas. Toda tela segue o padrão cabeçalho → cartão de status do dia → lista principal → estado vazio com uma frase motivacional ("Nenhuma quest em pé. É o desafio que tira da zona de conforto.").

| Tela | Rota | Para que serve | O que mostra e o que se cadastra |
| --- | --- | --- | --- |
| Início | / | Painel do dia | Saudação + data; anel de XP do dia; barra de nível; cartão "O Básico" (+5 XP por item); Rotina de hoje; Quests ativas; bloco Estado com sequência, escudos, vício em foco, Alter egos e Diário pendentes; feed Recente de XP ganho/perdido; botão Canalizar |
| Checklist | /checklist | Hábitos "inegociáveis" | Dias seguidos; abas Hoje/Ontem; Combo Diário; seções Hoje, Na semana e Seus hábitos. Novo hábito: nome, descrição, frequência (todo dia, X por semana, dias fixos, a cada N dias, só hoje, em uma data), tipo (marcar, número, cronômetro), prazo "até que horas" |
| Diário | /diario | Externalizar pensamento e registrar a vida | Botão Escrever hoje; calendário do mês com dias escritos; visão do ano por mês; contador de entradas. Dá para escrever até 3 dias atrás, mas sem pontuar |
| Quests | /quests | Desafios fora da zona de conforto | Abas Ativas/Concluídas. Nova quest: desafio, detalhe, dificuldade (Fácil 10, Normal 20, Difícil 40, Lendário 100 XP), repetição (pontual, semanal, mensal, anual), passos (um por linha), prazo |
| Vícios | /vicios | Contador de dias limpo | Total de dias limpos; vício "em foco" com dias limpos, melhor sequência, recaídas, botão Registrar recaída, histórico e marcos de 7/30/100 dias; lista dos outros vícios. Novo vício: só o nome, o contador começa em zero |
| Rotina | /rotina | Agenda semanal em blocos | Grade seg–dom, 05:00–22:00, com cores por categoria. Novo bloco: nome, início, fim, categoria (Trabalho, Exercício, Estudo, Lazer, Rotina, Outro), dias da semana |
| Desafios | /desafios | Um desafio fechado por vez | 4 modelos: Monk mode (30 dias), Detox de dopamina (14), Primeiro mês de academia (30), Reset financeiro (30) |
| Canalização | /canalizacao | Transformar impulso em ação | Contador do dia e total; +20 XP na primeira do dia; recentes. Fluxo de 4 passos; o passo 1 é respiração guiada (3/5/10 min), nota de 0 a 10 para a vontade e um motivo pra parar (fica só no aparelho), com observação opcional |
| Treinos | /treinos | Fichas e evolução | Abas Fichas, Histórico, Evolução. Nova ficha: nome, objetivo, duração; exercícios de peso ou cardio com séries, reps, carga (kg), RIR e descanso |
| Finanças | /financas | Receitas e despesas | Visão dia/semana/mês; resumo de receitas, despesas e saldo; lançamentos; recorrentes; caixinhas (metas de poupança). Nova entrada: tipo, valor, categoria (10 opções), descrição, repetição, data |
| Calendário | /calendario | Visão macro de todos os pilares | Mapa de calor do mês (sem atividade, ativo, dia forte com 100+ XP, dia Alfredo/Beto); XP no mês, dias ativos, dias Alfredo; clicar num dia mostra tudo daquele dia |
| Alter Egos | /alter-egos | Placar disciplina vs impulso | Placar do dia Alfredo × Beto, alimentado por votos automáticos; linha do tempo hora a hora; reflexão do dia (+10 XP); citação do dia; balanço histórico; fichas escritas de cada ego (nomes editáveis) |
| Perfil | /perfil | Conta, ajustes e conquistas | Identidade e faixas; estatísticas; personalização (cor de destaque, foto, fundo); modo diário de papel; sons; prestígio; tabela de perda de XP; fuso horário; acesso; exportar dados; sair/apagar conta; 40 medalhas com filtro por categoria |
| Onboarding | /onboarding | Primeiro acesso | Apresenta os 5 pilares e configura vícios e hábitos iniciais ("menos de 2 minutos") |
| Login | /login | Entrada sem senha | Email da compra → link + código de 6 dígitos |
| Suporte, Termos, Privacidade | /suporte, /termos, /privacidade | Páginas públicas | FAQ, formulário que abre o email, termos e política LGPD |

## Sistema de gamificação

O motor do app é um saldo de XP que sobe com ações e desce com omissões, com teto de perda diária para não desmotivar. O "hoje" é definido pelo fuso escolhido no Perfil.

**Como se ganha XP**

| Ação | XP |
| --- | --- |
| Item do checklist marcado | +5 (desmarcar devolve só o que deu) |
| Quest concluída | +10 Fácil · +20 Normal · +40 Difícil · +100 Lendário |
| Primeira canalização do dia | +20 |
| Reflexão do dia (Alfredo ou Beto) | +10 |
| Revisar uma recaída em até 24h | +10 de volta |
| Escrever no diário | pontua (valor não exibido); retroativo até 3 dias não pontua |

**Como se perde XP** (no máximo 40 XP a menos por dia)

| Evento | XP |
| --- | --- |
| Recaída registrada ("Tropeço") | −20 |
| Dia que fecha com checklist incompleto | −15 |
| Sequência zerada sem escudo | −20 |
| Dia sem diário | −5 (desligado no modo "diário de papel") |
| Quest abandonada | −10 |

**Progressão e mecânicas de retenção**

- **Níveis:** o Nível 1 pede 50 XP. Faixas visuais: Bronze (Lv 1), Prata (Lv 10), Ouro (Lv 20), Platina (Lv 30).
- **Prestígio:** no nível 30 dá para voltar ao 1 com uma estrela, de forma irrevogável. São três: Prestígio I, II e III.
- **Sequência e escudos:** dias seguidos com checklist completo. Ganha 1 escudo a cada 7 dias e guarda até 2; o escudo salva a sequência num dia ruim.
- **Combo diário:** bônus por completar todo o checklist do dia.
- **Alter egos como votos:** checklist, diário, canalização, quests e treino votam no Alfredo; recaída e tarefa atrasada votam no Beto. O placar do dia vira cor no Calendário.
- **40 medalhas** em 6 categorias (O Básico 8, Segundo Cérebro 6, Quests 8, Desafios 4, Alter Egos 5, Sistema & XP 9) e 4 raridades (comum, raro, épico, lendário). Exemplos: Semana Inegociável, 30 Dias Limpo, Identidade Forjada (90 dias com mais de 70% Alfredo), Aluno Nathan.
- **Feedback sensorial:** 9 sons ligados a eventos (vitória curta no checklist, fanfarra no level up, "damage hit" ao perder XP, tom neutro na recaída). O tom neutro na recaída parece pensado para não punir duas vezes.

## Modelo de dados e API

Cada tela busca seus dados numa rota REST própria em /api, sempre junto de /api/auth/me para checar a sessão. O Início é a exceção: chama /api/dashboard, que já vem agregado, e mais checklist, quests, rotina e vícios.

**Entidades principais** (campos vistos nas respostas da API)

| Entidade | Campos-chave |
| --- | --- |
| Usuário | name, email, level, total\_xp, current\_streak, best\_streak, prestige, xp\_progress (current, needed, percent) |
| Item do checklist | label, frequencia, vezes\_por\_semana, dias\_da\_semana, a\_cada\_dias, tipo, meta, unidade, prazo\_do\_dia, is\_recurring, last\_completed\_date, semana (feitos, meta, batida, semanas\_seguidas) |
| Dia do checklist | total, feitos, combo, xp\_today (gained, lost, net), ontem (aberto, programados, feitos, em\_risco) |
| Vício | addiction\_name, clean\_since, current\_streak, best\_streak, relapses |
| Recaída | trigger\_text, note, xp\_perdido, revisada\_em, xp\_devolvido |
| Evento de XP | amount, reason, pilar, time |
| Escudo | saldo, ganho\_em, usado\_em |
| Alter ego (dia) | votos, placar (alfredo, beto, emJogo), alfredo\_pct, reflections |
| Medalhas | mapa nome → conquistada; desafios (slug, nome, dias, aberta, melhor) |

**Rotas de API encontradas**

- Sessão: /api/auth/me, /api/auth/logout
- Painéis: /api/dashboard, /api/calendario?month=AAAA-MM
- Pilares: /api/checklist, /api/checklist/habitos, /api/vicios, /api/diario, /api/quests?filter=active, /api/desafios, /api/canalizacao, /api/vontades, /api/alter-egos, /api/alter-egos/ficha
- Módulos: /api/rotina, /api/fichas (treinos), /api/financas?month=, /api/financas/recorrentes, /api/financas/caixinhas
- Perfil: /api/perfil/stats, badges, name, avatar, background, customization (+ /reset), sounds, timezone, export, delete
- Servidor: /api/cron/check-penalties, pelo nome, um job agendado que aplica as perdas de XP no fechamento do dia

As regras de pontuação rodam no servidor, não no navegador: o frontend só mostra o que a API devolve. Por isso o código baixado não contém o cálculo de XP.

## Lições de design

A "organização mental" do app se resume a uma ideia: **todo dia é uma partida**, com placar (XP do dia), adversário (Beto) e consequência (perda de XP e da sequência). Os padrões que sustentam isso:

1. **Um painel que responde "como estou hoje?"** antes de qualquer outra coisa: XP do dia, o que vence hoje, o que está pendente.
2. **Perda com teto e com volta.** Perder XP motiva, mas o teto de 40/dia, o escudo e o +10 por revisar a recaída evitam que um dia ruim derrube tudo.
3. **Um botão de emergência sempre visível** (Canalizar) para o momento do impulso, no centro da barra do celular.
4. **A identidade como mecânica:** Alfredo vs Beto transforma hábitos em "votos" sobre quem você está virando, e não só em tarefas.
5. **Estados vazios que ensinam.** Cada tela vazia explica, numa frase, por que aquilo importa.
6. **Personalização que gera pertencimento:** cor de destaque, foto de fundo, nomes dos egos, sons.
7. **Um calendário que junta tudo**, para enxergar padrões ao longo de semanas.

## O que foi capturado

Mapa feito em 12/12/2026, navegando logado por todas as telas, sem alterar dados. O mapa descreve o que um usuário vê e o formato dos dados que as telas recebem. Não vieram, porque ficam no servidor: o cálculo de XP, o banco de dados e os passos 2 a 4 da Canalização, que só aparecem durante o uso. Os Termos de Uso (cláusula 5) proíbem engenharia reversa e scraping do app.
