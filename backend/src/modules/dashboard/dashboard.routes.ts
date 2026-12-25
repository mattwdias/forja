// Tela Início: o painel do dia.
import { moduleRoutes } from '../../http/router.ts';
import { dayPanel } from './dashboard.service.ts';

const route = moduleRoutes('dashboard');

route('GET', '/api/dashboard', {
  tag: 'Dashboard', summary: 'Resumo de hoje: XP, checklist, sequência, vício em foco, egos, diário, quests, metas e rotina. A melhor primeira chamada para um agente.',
}, ({ user }) => dayPanel(user));
