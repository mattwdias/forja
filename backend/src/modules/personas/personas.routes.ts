// Personas do assistente. Fazem parte do módulo assistant: com ele desligado, não dá para criar.
import { moduleRoutes } from '../../http/router.ts';
import { list, read, text } from '../../http/validate.ts';
import { requireAssistant } from '../assistant/assistant.service.ts';
import * as personas from './personas.service.ts';

const route = moduleRoutes('personas');
const FIELDS = { name: text, icon: text, prompt: text, sources: list, template: text };
const EXAMPLE_SOURCES = [{ kind: 'folder', value: 'Saúde/Treino' }, { kind: 'tag', value: 'dieta' }, { kind: 'note', value: 'ID_DA_NOTA' }];

route('GET', '/api/personas', {
  tag: 'Personas', apps: ['companion'],
  summary: 'Personas do assistente, com as fontes (notas, pastas, tags) e o tamanho da base de conhecimento: knowledge.mode é inline (as notas vão inteiras para a IA) ou search (passaram do espaço e a IA busca nelas). O Sigo (assistente do app) é a padrão e não aparece aqui.',
}, ({ user }) => personas.personas(user));

route('GET', '/api/personas/templates', {
  tag: 'Personas',
  summary: 'Modelos prontos (professor, personal trainer, engenheiro de IA) com o prompt e as notas sugeridas (as que têm no título, na pasta ou nas tags palavras do tema).',
}, ({ user }) => personas.templates(user));

route('POST', '/api/personas/preview', {
  tag: 'Personas',
  summary: 'Quais notas entrariam com estas fontes, quantos tokens ocupam e se cabem inteiras (mode inline) ou vão por busca (mode search). Notas com a tag privada nunca entram (private_skipped conta quantas ficaram de fora). Não grava nada.',
  body: { sources: EXAMPLE_SOURCES },
}, ({ user, body }) => personas.preview(user, body.sources));

route('GET', '/api/personas/:id', {
  tag: 'Personas', summary: 'Uma persona completa: prompt, fontes e a lista das notas que entram.',
}, ({ user, params }) => personas.persona(user, params.id));

route('POST', '/api/personas', {
  status: 201, tag: 'Personas',
  summary: 'Cria uma persona. name e prompt (o prompt do sistema dela); icon é um emoji. sources liga notas como base de conhecimento: kind note (value = id da nota), folder (a pasta e as subpastas) ou tag. Com template (professor, personal ou engenheiro), o que faltar vem do modelo, e sem sources entram as notas sugeridas.',
  body: { name: 'Personal trainer', icon: '🏋️', prompt: 'Você é meu personal trainer…', sources: EXAMPLE_SOURCES, template: null },
}, ({ user, body }) => {
  requireAssistant(user);
  return personas.create(user, read(body, FIELDS));
});

route('PATCH', '/api/personas/:id', {
  tag: 'Personas',
  summary: 'Edita nome, ícone, prompt ou fontes (sources substitui a lista inteira). Vale a partir da próxima mensagem, inclusive nas conversas já abertas.',
  body: { prompt: 'Você é meu personal trainer…', sources: EXAMPLE_SOURCES },
}, ({ user, params, body }) => personas.edit(user, params.id, read(body, FIELDS)));

route('DELETE', '/api/personas/:id', {
  tag: 'Personas', summary: 'Apaga a persona (as notas não mudam). As conversas com ela continuam no histórico, só para leitura.',
}, ({ user, params }) => personas.destroy(user, params.id));
