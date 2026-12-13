// Gera API.md a partir do catálogo de rotas (o mesmo que GET /api devolve). Uso: npm run docs
process.env.FORJA_DB = ':memory:';
const fs = require('fs'), path = require('path');
const { CATALOG } = require('../server/app');
const TAGS = { Meta: 'Descoberta', Auth: 'Autenticação', Profile: 'Perfil e configurações', Modules: 'Módulos', Dashboard: 'Painel e estado', Progress: 'XP, nível e medalhas', Habits: 'Hábitos', Checklist: 'Checklist do dia', Diary: 'Diário', Quests: 'Quests', Vices: 'Vícios', Routine: 'Rotina', Challenges: 'Desafios', Channeling: 'Canalização', Egos: 'Egos', Calendar: 'Calendário', Goals: 'Identidade, metas, planos de ação e semana', 'Vision board': 'Vision board', Videos: 'Vídeos (curadoria)', Notes: 'Notas (Markdown, ligações e mapa)', Shorts: 'Shorts (baralho com orçamento de tempo)', Music: 'Música de fundo', Workouts: 'Treinos', Finance: 'Finanças', Assistant: 'Assistente (chat, voz e anexos)', Reminders: 'Lembretes', Data: 'Dados (backup, demo, reset)' };
const order = [...Object.keys(TAGS), ...new Set(CATALOG.map(r => r.tag).filter(t => !TAGS[t]))];
const ex = p => p.replace(/:id\b/g, 'ID').replace(/:actionId/g, 'ACTION_ID').replace(/:relapseId/g, 'RELAPSE_ID').replace(/:index/g, '0').replace(/:slug/g, 'monk-mode').replace(/:day/g, '2026-12-12').replace(/:weekStart/g, '2026-12-07').replace(/:youtubeId/g, 'VIDEO_ID').replace(/:name\b/g, 'search_notes');
let md = `# Forja API

API REST do Forja. Tudo que o app faz passa por aqui, então um agente de IA consegue usar o sistema inteiro com curl.

- **Base:** \`http://localhost:3000\` (ou o endereço onde o servidor roda)
- **Catálogo vivo:** \`GET /api\` devolve todas as rotas com corpo de exemplo, em JSON. É o melhor ponto de partida para um agente.
- **Formato:** JSON em snake_case. Dias em \`YYYY-MM-DD\` no fuso do usuário; horários em \`HH:MM\`.
- **Respostas:** \`GET\` devolve o recurso direto. \`POST\`, \`PUT\`, \`PATCH\` e \`DELETE\` devolvem \`{ "data": …, "effects": … }\`. Em \`effects\` vem o XP que entrou ou saiu (\`xp_events\`, \`xp_delta\`), medalhas novas (\`new_badges\`), nível atual e \`level_up\`.
- **Erros:** \`{ "error": { "code", "message" } }\` com o status certo: 400 validação, 401 token, 404 não encontrado, 409 conflito.
- **Regras de XP:** ficam no servidor (\`GET /api/rules\`). Marcar um hábito pelo agente dá o mesmo XP que pelo app.

## Começando em 30 segundos

\`\`\`bash
BASE=http://localhost:3000

# 1. criar conta (ou /api/auth/login se já tiver) e guardar o token
TOKEN=$(curl -s -X POST $BASE/api/auth/register \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"voce@email.com","password":"minhasenha","name":"Matheus"}' | jq -r .token)

# 2. (opcional) carregar 34 dias de dados de exemplo
curl -s -X POST $BASE/api/demo -H "Authorization: Bearer $TOKEN"

# 3. ver o resumo de hoje
curl -s $BASE/api/dashboard -H "Authorization: Bearer $TOKEN" | jq
\`\`\`

### Token para um agente

O token de login vale 30 dias. Para um agente, crie um token **sem validade** e revogue quando quiser:

\`\`\`bash
curl -s -X POST $BASE/api/auth/tokens -H "Authorization: Bearer $TOKEN" \\
  -H 'Content-Type: application/json' -d '{"name":"meu-agente"}' | jq -r .data.token
\`\`\`

Também é aceito o cabeçalho \`X-API-Key: <token>\` no lugar de \`Authorization: Bearer\`.

### O fluxo metas → planos → rotina

\`\`\`bash
# meta com plano de ação (os 6 campos)
GOAL=$(curl -s -X POST $BASE/api/goals -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \\
  -d '{"title":"Correr uma meia maratona","area":"health","target_date":"2027-06-30","metric_unit":"km","metric_start":5,"metric_target":21,"metric_current":5,"if_then_plan":"Se chover, faço esteira"}' | jq -r .data.id)

# ação do plano
ACTION=$(curl -s -X POST $BASE/api/goals/$GOAL/actions -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \\
  -d '{"title":"Treinar 3x por semana","due_day":"2027-01-15"}' | jq -r .data.id)

# a ação vira bloco na rotina (ter e qui, 19h-20h)
curl -s -X POST $BASE/api/goals/$GOAL/actions/$ACTION/schedule -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \\
  -d '{"weekdays":[2,4],"start":"19:00","end":"20:00","category":"exercise"}'

# e um hábito que sustenta a meta entra no checklist
curl -s -X POST $BASE/api/goals/$GOAL/habits -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \\
  -d '{"label":"Correr 30 min","frequency":"weekdays","weekdays":[1,3,5]}'
\`\`\`

---

`;
for (const tag of order) {
  const rs = CATALOG.filter(r => r.tag === tag); if (!rs.length) continue;
  md += `## ${TAGS[tag] || tag}\n\n| Método | Rota | O que faz |\n|---|---|---|\n`;
  rs.forEach(r => md += `| \`${r.method}\` | \`${r.path}\` | ${r.summary}${r.auth ? '' : ' *(sem token)*'} |\n`);
  md += '\n';
  rs.forEach(r => {
    let c = `curl -s${r.method !== 'GET' ? ' -X ' + r.method : ''} "$BASE${ex(r.path)}"`;
    if (r.auth) c += ` \\\n  -H "Authorization: Bearer $TOKEN"`;
    if (r.raw) c += ` \\\n  -H 'Content-Type: image/jpeg' -H 'X-Filename: foto.jpg' \\\n  --data-binary @foto.jpg`;
    if (r.body) c += ` \\\n  -H 'Content-Type: application/json' \\\n  -d '${JSON.stringify(r.body).replace(/'/g, "'\\''")}'`;
    md += `**${r.method} ${r.path}** — ${r.summary}\n`;
    if (r.query) md += '\n' + Object.entries(r.query).map(([k, v]) => `- \`${k}\`: ${v}`).join('\n') + '\n';
    md += `\n\`\`\`bash\n${c}\n\`\`\`\n\n`;
  });
}
fs.writeFileSync(path.join(__dirname, '..', '..', 'docs', 'API.md'), md);
console.log(`API.md gerado com ${CATALOG.length} rotas`);
