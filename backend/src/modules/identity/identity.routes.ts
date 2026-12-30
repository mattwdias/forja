// Tela Identidade: quem a pessoa é, os valores e os princípios. É o passo 1 da cadeia.
import { moduleRoutes } from '../../http/router.ts';
import { list, read, text } from '../../http/validate.ts';
import { setIdentity } from './identity.service.ts';

const route = moduleRoutes('identity');

route('GET', '/api/identity', {
  tag: 'Identity', summary: 'Identidade: quem você é e os seus valores e princípios (o que sustenta e o que rejeita). É o critério que orienta as metas.',
}, ({ user }) => user.settings.identity);

route('PUT', '/api/identity', {
  tag: 'Identity', summary: 'Define a identidade.',
  body: { who_i_am: 'Alguém que cumpre o que promete a si mesmo', i_sustain: [{ title: 'Para mim mesmo', items: ['Treino', 'Sono', 'Honestidade'] }, { title: 'Para minha companheira', items: ['Presença'] }], i_reject: ['Rolagem infinita', 'Promessa vazia'] },
}, ({ user, body }) => setIdentity(user, read(body, { who_i_am: text, i_sustain: list, i_reject: list })));
