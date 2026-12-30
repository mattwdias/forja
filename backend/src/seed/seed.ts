// Dados de exemplo ("Ver o app com dados"): 34 dias de uma pessoa inventada, com as mesmas regras do jogo.
import { transaction } from '../db/db.ts';
import { checkBadges } from '../game/badges.ts';
import { defaultSettings, saveUser, type User } from '../game/user.ts';
import { startXp } from '../game/xp.ts';
import { isEn } from '../lib/lang.ts';
import { Demo } from './demo.ts';
import { toEnglish } from './english.ts';
import { simulateDays } from './history.ts';
import { addLife } from './life.ts';
import { addSetup } from './setup.ts';

export function seedDemo(user: User): void {
  const { timezone, accent_color } = user.settings;
  user.settings = {
    ...defaultSettings(timezone), onboarded: true, accent_color: accent_color || '#ffffff',
    good_ego_profile: 'Acorda cedo, treina mesmo cansado, fala a verdade e termina o que começa. Não negocia o sono nem o treino.',
    bad_ego_profile: 'Aparece à noite, cansado e entediado. Diz "só cinco minutinhos" e "amanhã você compensa".',
    identity: {
      who_i_am: 'Alguém que cumpre o que promete a si mesmo, com calma e constância.',
      i_sustain: [{ title: 'Para mim mesmo', items: ['Treino e sono em dia', 'Aprender um pouco todo dia', 'Dinheiro com propósito'] }, { title: 'Para com os outros', items: ['Honestidade comigo e com os outros'] }],
      i_reject: ['Rolagem infinita', 'Promessa vazia', 'Comparação com os outros', 'Gastar por impulso'],
    },
  };
  const demo = new Demo(user);
  user.settings.start_day = user.settings.last_closed_day = demo.start;
  transaction(() => {
    const setup = addSetup(demo);
    simulateDays(demo, setup);
    addLife(demo, setup);
    if (isEn()) toEnglish(user);
    saveUser(user);
  });
  checkBadges(startXp(user));
}
