import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { ROUTE_ALIASES } from './model/navigation';
import { emailLinkGuard } from './screens/auth/auth-flow.service';
import { connectGuard } from './screens/auth/connect.service';
import { HomeChatService } from './screens/dashboard/home-chat/home-chat.service';

/** O chat não é uma tela: #/assistant abre o Início com a conversa aberta, e ?voz=1 (atalho do app instalado) já entra no modo voz. */
const openAssistant: CanActivateFn = route => {
  inject(HomeChatService).openFromLink(route.queryParamMap.get('voz') === '1');
  return inject(Router).parseUrl('/dashboard');
};
const none: Routes[number]['children'] = [];

export const routes: Routes = [
  { path: 'dashboard', loadComponent: () => import('./screens/dashboard/dashboard').then(m => m.Dashboard) },
  { path: 'calendar', loadComponent: () => import('./screens/calendar/calendar').then(m => m.Calendar) },
  { path: 'checklist', loadComponent: () => import('./screens/checklist/checklist').then(m => m.Checklist) },
  { path: 'vision-board', loadComponent: () => import('./screens/vision-board/vision-board').then(m => m.VisionBoard) },
  { path: 'identity', loadComponent: () => import('./screens/identity/identity').then(m => m.Identity) },
  { path: 'goals', loadComponent: () => import('./screens/goals/goals').then(m => m.Goals) },
  { path: 'routine', loadComponent: () => import('./screens/routine/routine').then(m => m.Routine) },
  { path: 'diary', loadComponent: () => import('./screens/diary/diary').then(m => m.Diary) },
  { path: 'notes', loadComponent: () => import('./screens/notes/notes').then(m => m.Notes) },
  { path: 'vices', loadComponent: () => import('./screens/vices/vices').then(m => m.Vices) },
  { path: 'egos', loadComponent: () => import('./screens/egos/egos').then(m => m.Egos) },
  { path: 'challenges', loadComponent: () => import('./screens/challenges/challenges').then(m => m.Challenges) },
  { path: 'quests', loadComponent: () => import('./screens/quests/quests').then(m => m.Quests) },
  { path: 'workouts', loadComponent: () => import('./screens/workouts/workouts').then(m => m.Workouts) },
  { path: 'finance', loadComponent: () => import('./screens/finance/finance').then(m => m.Finance) },
  { path: 'videos', loadComponent: () => import('./screens/videos/videos').then(m => m.Videos) },
  { path: 'profile', loadComponent: () => import('./screens/profile/profile').then(m => m.Profile) },
  // PERSONAS DESLIGADAS: fora da tela por decisão do dono. Para religar, tire do comentário tudo que está marcado assim (e em frontend/test/ui.py),
  // ligue a IA (FORJA_AI=on) e religue no Companion.
  // { path: 'personas', loadComponent: () => import('./screens/personas/personas').then(m => m.Personas) },
  { path: 'connect', canActivate: [connectGuard], children: none },
  { path: 'assistant', canActivate: [openAssistant], children: none },
  ...['confirm-email', 'reset-password', 'confirm-new-email'].map(path => ({ path, canActivate: [emailLinkGuard], children: none })),
  ...Object.entries(ROUTE_ALIASES).map(([path, screen]) => ({ path, redirectTo: screen })),
  { path: '**', redirectTo: 'dashboard' },
];
