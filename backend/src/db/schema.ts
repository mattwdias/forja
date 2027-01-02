// O esquema do banco. As tabelas nascem aqui e as linhas têm tipo em tables.ts: mudou uma, mude a outra.
// Coluna nova: acrescente em ADDED_COLUMNS (bancos que já existem ganham a coluna ao abrir).
import type { Database } from 'better-sqlite3';

const TABLES = `
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  settings      TEXT NOT NULL DEFAULT '{}',   -- JSON: fuso, cor, fundo, sons, nomes dos egos, sequência…
  created_at    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS api_tokens (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,            -- só o hash SHA-256 fica salvo
  name         TEXT NOT NULL DEFAULT 'session',
  kind         TEXT NOT NULL DEFAULT 'session',  -- session | api | app (outro app do ecossistema; name = id dele)
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER,
  expires_at   INTEGER                            -- NULL = não expira (tokens de API)
);
CREATE TABLE IF NOT EXISTS media (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,          -- avatar | background
  mime       TEXT NOT NULL,
  data       BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS xp_events (
  id      TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ts      INTEGER NOT NULL,
  day     TEXT NOT NULL,             -- YYYY-MM-DD no fuso do usuário
  amount  INTEGER NOT NULL,
  reason  TEXT NOT NULL,
  pillar  TEXT NOT NULL,             -- basics | mind | quests | channeling | egos | workout | challenge | system
  ref     TEXT                       -- chave para desfazer (ex.: habit:<id>:<dia>)
);
CREATE INDEX IF NOT EXISTS xp_user_day ON xp_events(user_id, day);
CREATE INDEX IF NOT EXISTS xp_user_ref ON xp_events(user_id, ref);
CREATE TABLE IF NOT EXISTS habits (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label          TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  frequency      TEXT NOT NULL DEFAULT 'daily',  -- daily | times_per_week | weekdays | every_n_days | once | on_date
  times_per_week INTEGER,
  weekdays       TEXT NOT NULL DEFAULT '[]',     -- JSON [0..6], 0 = domingo
  every_n_days   INTEGER,
  on_date        TEXT,
  start_day      TEXT NOT NULL,
  type           TEXT NOT NULL DEFAULT 'check',  -- check | number | minutes
  goal           REAL,
  unit           TEXT NOT NULL DEFAULT '',
  due_time       TEXT,                           -- HH:MM opcional
  goal_id        TEXT,                           -- meta que este hábito sustenta (opcional)
  archived       INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS habit_logs (
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  day      TEXT NOT NULL,
  value    REAL NOT NULL,
  ts       INTEGER NOT NULL,
  PRIMARY KEY (habit_id, day)
);
CREATE TABLE IF NOT EXISTS combos (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS diary_entries (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  text       TEXT NOT NULL,
  gratitude  TEXT NOT NULL DEFAULT '[]',
  milestone  TEXT NOT NULL DEFAULT '',
  emotions   TEXT NOT NULL DEFAULT '[]',          -- JSON [nome], grupos definidos em settings.emotions
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS quests (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  detail     TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'normal',   -- easy | normal | hard | legendary
  category   TEXT,                             -- social | coragem | corpo | mente | aventura | gentileza | responsa | evento (game/catalog.ts)
  repeat     TEXT NOT NULL DEFAULT 'once',     -- once | weekly | monthly | yearly
  steps      TEXT NOT NULL DEFAULT '[]',       -- JSON [{title, done}]
  due_day    TEXT,
  status     TEXT NOT NULL DEFAULT 'active',   -- active | completed | abandoned
  created_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE TABLE IF NOT EXISTS vices (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  clean_since INTEGER NOT NULL,
  best_streak INTEGER NOT NULL DEFAULT 0,
  focus       INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS relapses (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vice_id     TEXT NOT NULL REFERENCES vices(id) ON DELETE CASCADE,
  ts          INTEGER NOT NULL,
  trigger     TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT '',
  lesson      TEXT NOT NULL DEFAULT '',
  reviewed_at INTEGER
);
CREATE TABLE IF NOT EXISTS routine_blocks (
  id       TEXT PRIMARY KEY,
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  start    TEXT NOT NULL,     -- HH:MM
  end      TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',  -- work | exercise | study | leisure | routine | other
  weekdays TEXT NOT NULL DEFAULT '[]',
  goal_id   TEXT,                           -- meta ligada (opcional)
  action_id TEXT                            -- ação do plano que este bloco executa (opcional)
);
CREATE TABLE IF NOT EXISTS challenges (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug        TEXT NOT NULL,
  start_day   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active',  -- active | completed | quit
  checks      TEXT NOT NULL DEFAULT '{}',      -- JSON {dia: [bool, …]}
  finished_at INTEGER
);
CREATE TABLE IF NOT EXISTS channelings (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ts           INTEGER NOT NULL,
  breathing_minutes INTEGER NOT NULL DEFAULT 0,
  urge_before  INTEGER NOT NULL,
  urge_after   INTEGER NOT NULL,
  reason       TEXT NOT NULL DEFAULT '',
  action       TEXT NOT NULL,
  note         TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS workout_plans (
  id        TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  goal      TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER,
  rest_seconds     INTEGER NOT NULL DEFAULT 90,
  exercises TEXT NOT NULL DEFAULT '[]'   -- JSON [{name, kind, sets, reps, weight_kg, rir}]
);
CREATE TABLE IF NOT EXISTS workout_sessions (
  id        TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id   TEXT,
  name      TEXT NOT NULL,
  ts        INTEGER NOT NULL,
  day       TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  sets      TEXT NOT NULL DEFAULT '[]',  -- JSON [{exercise, weight_kg, reps, done}]
  volume_kg REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS finance_entries (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type         TEXT NOT NULL,       -- income | expense
  amount       REAL NOT NULL,
  category     TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  day          TEXT NOT NULL,
  recurring_id TEXT
);
CREATE INDEX IF NOT EXISTS fin_user_day ON finance_entries(user_id, day);
CREATE TABLE IF NOT EXISTS finance_recurring (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  amount      REAL NOT NULL,
  category    TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  every       TEXT NOT NULL,        -- week | month | year
  start_day   TEXT NOT NULL,
  last_day    TEXT
);
CREATE TABLE IF NOT EXISTS savings_goals (
  id      TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name    TEXT NOT NULL,
  target  REAL NOT NULL,
  saved   REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ego_reflections (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  winner  TEXT NOT NULL,   -- good | bad
  PRIMARY KEY (user_id, day)
);
-- Metas → planos de ação → rotina/hábitos
CREATE TABLE IF NOT EXISTS goals (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  area          TEXT NOT NULL DEFAULT 'personal',  -- health | career | finance | relationships | mind | learning | leisure | spirituality | personal
  why           TEXT NOT NULL DEFAULT '',          -- o motivo: por que essa meta importa
  target_date   TEXT,
  metric_unit   TEXT NOT NULL DEFAULT '',
  metric_start  REAL,
  metric_target REAL,
  metric_current REAL,
  -- plano de ação (template de 6 campos)
  obstacles          TEXT NOT NULL DEFAULT '',   -- possíveis dificuldades
  short_term_benefits TEXT NOT NULL DEFAULT '',  -- benefícios a curto prazo
  mid_term_benefits  TEXT NOT NULL DEFAULT '',   -- benefícios a médio prazo
  if_then_plan       TEXT NOT NULL DEFAULT '',   -- se acontecer X, farei Y (com gentileza comigo)
  expected_feeling   TEXT NOT NULL DEFAULT '',   -- como vou me sentir ao concluir
  status        TEXT NOT NULL DEFAULT 'active',    -- active | achieved | dropped
  created_at    INTEGER NOT NULL,
  achieved_at   INTEGER
);
CREATE TABLE IF NOT EXISTS goal_actions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_id    TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,                        -- o quê
  how        TEXT NOT NULL DEFAULT '',             -- como
  due_day    TEXT,                                 -- quando
  status     TEXT NOT NULL DEFAULT 'todo',         -- todo | doing | done
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  done_at    INTEGER
);
CREATE TABLE IF NOT EXISTS vision_items (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL DEFAULT 'image',        -- image | quote | text
  title      TEXT NOT NULL DEFAULT '',
  text       TEXT NOT NULL DEFAULT '',
  author     TEXT NOT NULL DEFAULT '',
  media_id   TEXT,                                 -- imagem enviada
  image_url  TEXT,                                 -- ou imagem por link
  area       TEXT NOT NULL DEFAULT 'personal',
  goal_id    TEXT,
  year       INTEGER NOT NULL,                     -- quadro "Meus objetivos" por ano
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS weekly_plans (
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start     TEXT NOT NULL,                    -- segunda-feira, YYYY-MM-DD
  priorities     TEXT NOT NULL DEFAULT '[]',       -- até 3 ids de metas
  focus          TEXT NOT NULL DEFAULT '',
  went_well      TEXT NOT NULL DEFAULT '',         -- revisão: o que avançou
  got_stuck      TEXT NOT NULL DEFAULT '',         -- o que travou
  adjust         TEXT NOT NULL DEFAULT '',         -- o que ajustar
  reviewed_at    INTEGER,
  PRIMARY KEY (user_id, week_start)
);
-- Curadoria de vídeos (YouTube via RSS, sem chave de API)
CREATE TABLE IF NOT EXISTS video_categories (
  id       TEXT PRIMARY KEY,
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS video_channels (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id        TEXT NOT NULL REFERENCES video_categories(id) ON DELETE CASCADE,
  name               TEXT NOT NULL,
  youtube_channel_id TEXT NOT NULL,                -- UC…
  last_fetched_at    INTEGER,
  last_error         TEXT
);
CREATE TABLE IF NOT EXISTS videos (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  youtube_id   TEXT NOT NULL,
  channel_id   TEXT NOT NULL REFERENCES video_channels(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  channel_name TEXT NOT NULL,
  published_at TEXT NOT NULL,
  is_short     INTEGER NOT NULL DEFAULT 0,       -- 1 = Short (vai para o baralho com orçamento de tempo)
  watched_at   INTEGER,
  favorite_at  INTEGER,
  PRIMARY KEY (user_id, youtube_id)
);
CREATE INDEX IF NOT EXISTS videos_user_pub ON videos(user_id, published_at);
-- Vídeos que a pessoa guardou pelo link, sem canal na curadoria. Sem favorite_at, só espera ela mudar de ideia
CREATE TABLE IF NOT EXISTS saved_videos (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  youtube_id   TEXT NOT NULL,
  title        TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT '',
  added_at     INTEGER NOT NULL,
  watched_at   INTEGER,
  favorite_at  INTEGER,
  PRIMARY KEY (user_id, youtube_id)
);
-- Cursos: links para plataformas externas (Alura, Udemy…), não são vídeos do YouTube
CREATE TABLE IF NOT EXISTS course_links (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  url        TEXT NOT NULL,
  platform   TEXT NOT NULL DEFAULT '',            -- o site, sem www (ex.: alura.com.br)
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
-- Notas livres (Markdown), independentes do diário, com ligações a outros itens
CREATE TABLE IF NOT EXISTS notes (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',          -- Markdown; [[Título]] liga a outra nota
  folder     TEXT NOT NULL DEFAULT '',
  tags       TEXT NOT NULL DEFAULT '[]',
  pinned     INTEGER NOT NULL DEFAULT 0,
  source     TEXT,                              -- de onde veio (ex.: vida-pessoal)
  source_id  TEXT,                              -- id original (ex.: apple-note-id)
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_user ON notes(user_id, updated_at);
CREATE TABLE IF NOT EXISTS note_links (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note_id     TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,                    -- goal | goal_action | habit | routine_block | quest | vice | note | vision_item
  target_id   TEXT NOT NULL,
  PRIMARY KEY (note_id, target_type, target_id)
);
CREATE TABLE IF NOT EXISTS reminders (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  due_at      INTEGER,                        -- epoch ms; NULL = sem hora (lista de pendências)
  source      TEXT NOT NULL DEFAULT 'app',    -- app | chat | voice | api
  created_at  INTEGER NOT NULL,
  notified_at INTEGER,                        -- quando o app avisou
  done_at     INTEGER
);
CREATE INDEX IF NOT EXISTS reminders_user_due ON reminders(user_id, done_at, due_at);
CREATE TABLE IF NOT EXISTS chat_conversations (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL DEFAULT 'Nova conversa',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL,              -- user | assistant
  content         TEXT NOT NULL,
  meta            TEXT NOT NULL DEFAULT '{}', -- JSON: ferramentas usadas, sugestões, itens criados
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_messages_conv ON chat_messages(conversation_id, created_at);
CREATE TABLE IF NOT EXISTS badges (
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id  TEXT NOT NULL,
  earned_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, badge_id)
);
`;

/** Colunas que vieram depois da primeira versão, na ordem em que entraram. */
const ADDED_COLUMNS: [table: string, column: string][] = [
  ['videos', 'is_short INTEGER NOT NULL DEFAULT 0'],
  ['media', 'name TEXT'], // nome original (anexos do assistente)
  ['course_links', 'login TEXT'], // acesso à plataforma do curso: só com o cofre aberto
  ['course_links', 'password TEXT'],
  ['course_links', 'goal_id TEXT'], // meta à qual o curso está ligado (sem FK: a meta apagada solta o curso)
  ['course_links', 'done_at INTEGER'], // concluído quando
  ['course_links', 'certificate_id TEXT'], // id do arquivo em media (kind certificate)
  ['chat_conversations', 'summary TEXT'], // resumo das mensagens antigas (ai/context.ts)
  ['chat_conversations', 'summary_until INTEGER'], // created_at da última mensagem resumida
  ['quests', 'category TEXT'], // categoria (Gerar quest)
  ['vices', "plan TEXT NOT NULL DEFAULT ''"], // plano para a hora difícil ("quando a vontade vier, eu vou…")
  ['channelings', 'vice_id TEXT'], // vontade vencida de qual vício
  ['relapses', 'prev_clean_since INTEGER'], // para desfazer a recaída
  ['relapses', 'prev_best INTEGER'],
  ['chat_conversations', 'persona_id TEXT'], // persona da conversa (NULL = Sigo); sem FK: persona apagada deixa a conversa só para leitura
  ['notes', 'hidden INTEGER NOT NULL DEFAULT 0'], // nota no cofre: fora do mapa, da lista, da busca e da IA
  ['api_tokens', 'vault_until INTEGER'], // até quando o cofre de notas fica aberto nesta sessão
  ['weekly_plans', 'feeling INTEGER'], // revisão: como a pessoa está, de 1 (mal) a 5 (muito bem)
  ['weekly_plans', "rethink TEXT NOT NULL DEFAULT '[]'"], // revisão: ids das metas que perderam o sentido
  ['habits', 'said TEXT'], // JSON { label, words }: jeitos de dizer que fez, em inglês e em português (assistant/offline.service.ts)
];

const LATER_TABLES = `
-- personas do assistente: prompt próprio e notas como base de conhecimento (ai/personas.ts)
CREATE TABLE IF NOT EXISTS personas (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  icon       TEXT NOT NULL DEFAULT '',
  prompt     TEXT NOT NULL DEFAULT '',
  template   TEXT,                       -- modelo de onde veio (professor, personal, engenheiro)
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS persona_sources (
  persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,              -- note (value = id da nota) | folder (pasta e subpastas) | tag
  value      TEXT NOT NULL,
  PRIMARY KEY (persona_id, kind, value)
);
-- links por e-mail (confirmar conta, redefinir senha, trocar e-mail): só o hash do token fica salvo, uso único
CREATE TABLE IF NOT EXISTS auth_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,              -- verify | reset | email | app
  token_hash TEXT NOT NULL UNIQUE,
  email      TEXT,                       -- novo e-mail (kind = email)
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(user_id, kind);
-- entrar com a biometria do aparelho (passkey, http/webauthn.ts): só a chave pública fica aqui
CREATE TABLE IF NOT EXISTS passkeys (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id     TEXT NOT NULL UNIQUE,      -- o id que o aparelho deu (base64url)
  public_key        TEXT NOT NULL,             -- SPKI em base64url
  counter           INTEGER NOT NULL DEFAULT 0, -- quantas vezes assinou; 0 para sempre nos aparelhos que não contam (Apple)
  name              TEXT NOT NULL DEFAULT '',
  created_at        INTEGER NOT NULL,
  last_used_at      INTEGER,
  last_challenge_at INTEGER NOT NULL DEFAULT 0  -- hora do último desafio aceito: o mesmo não entra duas vezes
);
`;

export function createSchema(db: Database): void {
  db.pragma('foreign_keys = ON');
  db.exec(TABLES);
  for (const [table, column] of ADDED_COLUMNS) addColumn(db, table, column);
  db.exec(LATER_TABLES);
  // confirmação de e-mail: quem já tinha conta antes dela conta como confirmado
  if (addColumn(db, 'users', 'email_verified_at INTEGER')) db.exec('UPDATE users SET email_verified_at = created_at');
}

function addColumn(db: Database, table: string, column: string): boolean {
  const name = column.split(' ')[0];
  const existing = db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[];
  if (existing.some(info => info.name === name)) return false;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column}`);
  return true;
}
